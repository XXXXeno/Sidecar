using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;

namespace Sidecar
{
    // Only the build's explicit file list is installed. Recheck the files before
    // use, including the runtime. A missing or damaged file can be repaired offline.
    internal static class Package
    {
        private static readonly Assembly Bundle = typeof(Package).Assembly;
        internal static string Version
        {
            get { return Bundle.GetName().Version.ToString(3); }
        }

        private static string Digest(Stream stream)
        {
            using (var hash = new SHA256Cng())
                return BitConverter.ToString(hash.ComputeHash(stream)).Replace("-", "");
        }

        private static void RejectLink(string path)
        {
            if ((File.GetAttributes(path) & FileAttributes.ReparsePoint) != 0)
                throw new IOException("A Sidecar cache item points to another location.");
        }

        private static string Subfolder(string parent, string name)
        {
            string path = Path.Combine(parent, name);
            Directory.CreateDirectory(path);
            RejectLink(path);
            return path;
        }

        private static bool Valid(string file, string hash, long size)
        {
            if (!File.Exists(file)) return false;
            RejectLink(file);
            using (var stream = File.OpenRead(file))
                return stream.Length == size && Digest(stream) == hash;
        }

        private static void InstallFile(string path, ZipArchiveEntry entry, string expected)
        {
            if (Valid(path, expected, entry.Length)) return;
            string staged = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try
            {
                using (var input = entry.Open())
                using (var output = new FileStream(staged, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                    input.CopyTo(output);
                if (!Valid(staged, expected, entry.Length))
                    throw new InvalidDataException("Sidecar package verification failed.");
                if (File.Exists(path))
                {
                    RejectLink(path);
                    File.Replace(staged, path, null);
                }
                else File.Move(staged, path);
            }
            finally
            {
                if (File.Exists(staged)) File.Delete(staged);
            }
        }

        internal static string Prepare()
        {
            var files = new Dictionary<string, string>(StringComparer.Ordinal);
            var local = Environment.GetEnvironmentVariable("LOCALAPPDATA");
            if (String.IsNullOrWhiteSpace(local) || !Path.IsPathRooted(local))
                local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string root = Subfolder(local, "Sidecar");
            string build;
            using (var manifest = Bundle.GetManifestResourceStream("Sidecar.files"))
            {
                build = Version + "-" + Digest(manifest).Substring(0, 12).ToLowerInvariant();
                manifest.Position = 0;
                using (var reader = new StreamReader(manifest, Encoding.UTF8))
                {
                    string line;
                    while ((line = reader.ReadLine()) != null)
                    {
                        if (line.Length < 66 || line[64] != '\t') throw new InvalidDataException();
                        files.Add(line.Substring(65), line.Substring(0, 64));
                    }
                }
            }
            string folder = Subfolder(Subfolder(root, "app"), build);
            using (var payload = Bundle.GetManifestResourceStream("Sidecar.zip"))
            using (var zip = new ZipArchive(payload, ZipArchiveMode.Read))
            {
                foreach (var entry in zip.Entries)
                {
                    string expected;
                    if (!files.TryGetValue(entry.FullName, out expected)) throw new InvalidDataException();
                    files.Remove(entry.FullName);
                    string[] parts = entry.FullName.Split('/');
                    string dir = folder;
                    for (int i = 0; i < parts.Length; i++)
                    {
                        if (parts[i].Length == 0 || parts[i] == "." || parts[i] == ".." ||
                            parts[i].IndexOfAny(Path.GetInvalidFileNameChars()) >= 0)
                            throw new InvalidDataException();
                        if (i < parts.Length - 1) dir = Subfolder(dir, parts[i]);
                    }
                    InstallFile(Path.Combine(dir, parts[parts.Length - 1]), entry, expected);
                }
                if (files.Count != 0) throw new InvalidDataException("Missing files.");
            }
            return folder;
        }
    }
}
