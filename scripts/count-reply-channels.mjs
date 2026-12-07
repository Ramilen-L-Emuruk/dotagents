// 会話の記録（セッションの jsonl）から、利用者に届かなかった文と英語の本文を数える。
// 使い方: node <置き場所>/count-reply-channels.mjs <記録の jsonl> [--since 2026-11-18T00:00] [--until …] [--examples 5]
//
// 数える 2 つ（2026-11-17 に数えた基準と同じ。起点の値は、ある端末の 11-17 のセッション）:
// - 届かなかった文: 中身のある考え（thinking の文字が 1 字以上）を持ち、本文（text）を 1 つも持たない返事。
//   Opus 5.5 ではツールの間に書いた短い文が「進み具合の知らせ」として thinking に入り、要約で届く（公式「Prompting Claude Opus 5.5」）。
//   起点: 11-11〜11-17 で 314 件（中身のある考えを持つ返事のすべて）
// - 英語の本文: 40 字以上の本文のうち、日本語の字（かな・漢字）が 20 字未満で、英字がその 3 倍を超えるもの。
//   起点: 11-17 のセッションで本文 642 件中 213 件（約 33%）
// 返事は message.id でまとめる（1 つの返事が記録の複数の行に分かれるため）。
import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

const args = process.argv.slice(2)
// 記録のファイルは、--名前 でも、--名前 の直後の値でもない最初の引数
const file = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')))
const opt = name => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : null }
if (!file) {
  console.error('記録の jsonl を渡してください（例: ~/.claude/projects/<プロジェクト>/<セッションID>.jsonl）')
  process.exit(2)
}
const since = opt('since'), until = opt('until')
const nEx = Number(opt('examples') ?? 5)

const replies = new Map()
let textTotal = 0, textEnglish = 0
const exEnglish = [], exHidden = []
const rl = createInterface({ input: createReadStream(file) })
rl.on('line', line => {
  if (!line.includes('"assistant"')) return
  let o
  try { o = JSON.parse(line) } catch { return }
  if (o.type !== 'assistant' || !Array.isArray(o.message?.content)) return
  const ts = o.timestamp ?? ''
  if (since && ts < since) return
  if (until && ts >= until) return
  const id = o.message.id
  const r = replies.get(id) ?? { ts, thinking: '', text: 0 }
  for (const c of o.message.content) {
    if (c.type === 'thinking' && c.thinking) r.thinking += c.thinking
    if (c.type === 'text' && c.text) {
      r.text++
      if (c.text.length >= 40) {
        textTotal++
        const jp = (c.text.match(/[぀-ヿ一-鿿]/g) ?? []).length
        const lat = (c.text.match(/[A-Za-z]/g) ?? []).length
        if (jp < 20 && jp * 3 < lat) {
          textEnglish++
          if (exEnglish.length < nEx) exEnglish.push(`${ts.slice(0, 16)} ${c.text.slice(0, 70).replace(/\n/g, ' ')}`)
        }
      }
    }
  }
  replies.set(id, r)
})
rl.on('close', () => {
  let hidden = 0
  for (const r of replies.values()) {
    if (r.thinking.length > 0 && r.text === 0) {
      hidden++
      if (exHidden.length < nEx) exHidden.push(`${r.ts.slice(0, 16)} ${r.thinking.slice(0, 70).replace(/\n/g, ' ')}`)
    }
  }
  const pct = (a, b) => (b ? `${((a / b) * 100).toFixed(1)}%` : '—')
  console.log(`範囲: ${since ?? '最初'} 〜 ${until ?? '最後'}`)
  console.log(`返事: ${replies.size} 件`)
  console.log(`届かなかった文（中身のある考えがあり本文が無い返事）: ${hidden} 件（返事の ${pct(hidden, replies.size)}）`)
  console.log(`英語の本文: 40 字以上の本文 ${textTotal} 件中 ${textEnglish} 件（${pct(textEnglish, textTotal)}）`)
  if (exHidden.length) { console.log('届かなかった文の例:'); for (const e of exHidden) console.log(`  ${e}`) }
  if (exEnglish.length) { console.log('英語の本文の例:'); for (const e of exEnglish) console.log(`  ${e}`) }
})
