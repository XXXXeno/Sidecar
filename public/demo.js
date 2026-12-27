// This sample exists only inside a deliberately started replay.
// It never enters the live reader, the phone feed or the notifications pipeline.
export function demoSession(now = Date.now()) {
  const start = now - 215000
  const title = 'Build a photo gallery'
  const at = (s, kind, tool, file, extra) => ({
    t: start + s * 1000,
    kind,
    tool,
    ...(file ? { file, fileId: file } : {}),
    ...extra,
  })
  const task = (id, subject, status) => ({ id, subject, status })
  const plan = (a, b, c) => ({
    reset: true,
    tasks: [
      task('1', 'Lay out the image grid', a),
      task('2', 'Polish keyboard navigation', b),
      task('3', 'Run gallery tests', c),
    ],
  })
  const main = {
    id: 'sample-main',
    title,
    project: 'Studio',
    agent: false,
    role: 'Claude',
    model: 'Sample session',
    events: [
      at(0, 'request'),
      at(3, 'call', 'TodoWrite'),
      at(5, 'ok', 'TodoWrite', null, plan('in_progress', 'pending', 'pending')),
      at(8, 'call', 'Read', 'Gallery.tsx'),
      at(15, 'ok', 'Read', 'Gallery.tsx'),
      at(17, 'call', 'Agent', null, { subject: 'Review keyboard navigation' }),
      at(20, 'call', 'Agent', null, { subject: 'Check the image grid' }),
      at(24, 'call', 'Edit', 'Gallery.tsx'),
      at(40, 'ok', 'Edit', 'Gallery.tsx', { plus: 32, minus: 8, duration: 16000 }),
      at(44, 'call', 'Edit', 'gallery.css'),
      at(58, 'ok', 'Edit', 'gallery.css', { plus: 22, minus: 3, duration: 14000 }),
      at(60, 'call', 'TodoWrite'),
      at(62, 'ok', 'TodoWrite', null, plan('completed', 'in_progress', 'in_progress')),
      at(65, 'call', 'Edit', 'Gallery.tsx'),
      at(88, 'ok', 'Edit', 'Gallery.tsx', { plus: 8, minus: 4, duration: 23000 }),
      at(90, 'call', 'Read', 'keys.ts'),
      at(108, 'ok', 'Read', 'keys.ts'),
      at(110, 'call', 'Edit', 'keys.ts'),
      at(137, 'ok', 'Edit', 'keys.ts', { plus: 13, minus: 1, duration: 27000 }),
      at(139, 'call', 'Build'),
      at(157, 'ok', 'Build', null, { duration: 18000 }),
      at(164, 'call', 'TodoWrite'),
      at(166, 'ok', 'TodoWrite', null, plan('completed', 'completed', 'completed')),
      at(170, 'question', 'AskUserQuestion'),
      at(194, 'ok', 'AskUserQuestion'),
      at(198, 'talk'),
      at(208, 'done'),
    ],
  }
  const research = {
    id: 'sample-explore',
    agent: true,
    title: 'Review keyboard navigation',
    role: 'Explore',
    events: [
      at(18, 'request'),
      at(23, 'call', 'Grep'),
      at(31, 'ok', 'Grep'),
      at(36, 'call', 'Read', 'keys.ts'),
      at(53, 'ok', 'Read', 'keys.ts'),
      at(55, 'call', 'Read', 'Dialog.tsx'),
      at(74, 'ok', 'Read', 'Dialog.tsx'),
      at(77, 'call', 'Read', 'FocusTrap.tsx'),
      at(97, 'ok', 'Read', 'FocusTrap.tsx'),
      at(103, 'done'),
    ],
  }
  const tests = {
    id: 'sample-tests',
    agent: true,
    title: 'Test the image grid',
    role: 'Test runner',
    events: [
      at(21, 'request'),
      at(26, 'call', 'Read', 'gallery.test.ts'),
      at(35, 'ok', 'Read', 'gallery.test.ts'),
      at(38, 'call', 'Edit', 'gallery.test.ts'),
      at(54, 'ok', 'Edit', 'gallery.test.ts', { plus: 18, minus: 2, duration: 16000 }),
      at(60, 'call', 'Test'),
      at(84, 'error', 'Test', null, { duration: 24000 }),
      at(92, 'call', 'Read', 'gallery.test.ts'),
      at(112, 'ok', 'Read', 'gallery.test.ts'),
      at(119, 'call', 'Test'),
      at(150, 'ok', 'Test', null, { duration: 31000 }),
      at(158, 'done'),
    ],
  }
  return {
    id: main.id,
    title,
    project: main.project,
    workers: [main, research, tests],
    last: main.events.at(-1).t,
    demo: true,
  }
}
