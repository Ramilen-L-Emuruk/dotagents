// 締めの報告の下書きに、日本語の文になっていない行が無いかを数える。
// 使い方: node <置き場所>/check-ja.mjs <下書きのファイル>
// 数えるのは「ひらがな・カタカナを 1 字も含まないのに、英字の語を 3 つ以上含む行」。コードの囲み（```）の中・表の区切り行・空行は数えない。
// 見つかった行を出して終了コード 1、無ければ OK と出して 0。
import { readFileSync } from 'node:fs'

const file = process.argv[2]
if (!file) {
  console.error('下書きのファイルを渡してください')
  process.exit(2)
}
const lines = readFileSync(file, 'utf8').split(/\r?\n/)
let inFence = false
const bad = []
lines.forEach((raw, i) => {
  const line = raw.trim()
  if (line.startsWith('```')) { inFence = !inFence; return }
  if (inFence || line === '' || /^\|?[\s:|-]+\|?$/.test(line)) return
  // インラインのコードは数えない
  const text = line.replace(/`[^`]*`/g, '')
  const kana = /[ぁ-ゟァ-ヿ]/.test(text)
  const words = (text.match(/[A-Za-z]{2,}/g) ?? []).length
  if (!kana && words >= 3) bad.push(`${i + 1}: ${raw}`)
})
// 方針の文はツールの結果の中に置くと効く（2026-11-17 に調べた dev.to の検証で、ツールの結果に置いた場合は 100 回中 0 回。
// rules/common/communication.md の「15 回 → 1 回」は、文の形を比べた別の条件の数）。合否どちらでも最後に出す
const POLICY = '利用者に見せる進み具合・問い・報告は日本語で書く。英語を使ってよいのは、利用者以外が読むもの（エージェントへの指示・コード・識別子・コミット・保存する資料）と原文の引用だけ。'
if (bad.length > 0) {
  console.log(`日本語になっていない行が ${bad.length} 行:`)
  for (const b of bad) console.log(b)
  console.log(POLICY)
  process.exit(1)
}
console.log(`OK。${POLICY}`)
