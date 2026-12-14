// /pdd-status: the verification checklist in a pane where Claude Code can draw one, else as text for the person alone.
// Claude Code reads this module before it loads it: each $.x.y call is written in full and each event name is a literal.
const PANE = 'pdd-status'
// What the pane shows: the words typed after /pdd-status, the width pdd-kit fitted them to (0: none), and the lines.
let shown = { words: [], width: 0, lines: [] }

async function readStatus($, words, width) {
  const argv = [$.plugin.root + '/scripts/pdd-status', ...words, ...(width > 0 ? ['--width', String(width)] : [])]
  try {
    const run = await $.process.run(argv, { cwd: $.plugin.root, env: await $.process.hookEnv(), timeoutMs: 30000 })
    return run.stdout.replace(/\s+$/, '') || "PDD Kit can't show progress: it printed nothing."
  } catch (error) {
    return "PDD Kit can't show progress: " + String(error)
  }
}

export function register(on) {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    try {
      await $.command.register({ name: 'pdd-status', description: 'Show where the verification run stands', argumentHint: '[links | <number>]' })
    } catch {}
    return started
  })

  on('command.run', { command: 'pdd-status' }, async ($, e) => {
    const words = (e.args || '').trim().split(/\s+/).filter(Boolean).slice(0, 1)
    const text = await readStatus($, words, 0)
    shown = { words, width: 0, lines: text.split('\n') }
    try {
      const widest = Math.max(...shown.lines.map(line => line.length))
      const opened = await $.ui.open({ id: PANE, title: 'PDD status', focus: true, closeOnEscape: true, columns: widest + 1 })
      if (opened.isPlaced) {
        $.ui.invalidate('ui.render')
        return {}
      }
    } catch {}
    return { text, isTextDisplayOnly: true }
  })

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (e.requestId !== PANE) return next(e)
    // pdd-kit fits the checklist to the pane's width, shortening step names rather than wrapping a step's status.
    const room = e.props.bodyColumns
    const widest = Math.max(...shown.lines.map(line => line.length))
    if (!shown.refitting && room > 0 && room !== shown.width && (widest > room || shown.width > 0)) {
      const pane = shown
      pane.refitting = true
      readStatus($, pane.words, room).then(text => {
        if (shown !== pane) return
        shown = { words: pane.words, width: room, lines: text.split('\n') }
        $.ui.invalidate('ui.render')
      })
    }
    const { Box, Text } = $.ui.resolve(e)
    return Box({
      flexDirection: 'column',
      children: [
        Box({ flexDirection: 'column', overflowY: 'scroll', children: shown.lines.map(line => Text({ children: [line || ' '] })) }),
        Text({ dimColor: true, children: ['Esc closes · /pdd-status links numbers what opens, /pdd-status <number> opens it'] }),
      ],
    })
  })
}
