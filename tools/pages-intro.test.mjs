import assert from 'node:assert/strict'
import test from 'node:test'
import { checkIntroduction, stageIntroduction } from './pages-intro.mjs'

const repo = 'https://github.com/FunPineapple/Borrow-The-Moon'
const mark = '<a aria-label="Source on GitHub (opens in a new tab)" href="' + repo +
  '" target="_blank" rel="noopener noreferrer"><svg aria-hidden="true"></svg></a>'
function check(html) {
  const page = '<a href="../">Play</a>' + html
  checkIntroduction(new Map([['index.html', Buffer.from(page)]]))
}

test('the introduction can offer the project repository in a separate tab', () => {
  check(mark)
  check(mark.replace('noopener noreferrer', 'noreferrer noopener'))
  check('')
})

test('landing-first sites route each Play link and preserve the original article', () => {
  const links = '<a data-play href="../" aria-label="Play Borrow the Moon"><svg></svg></a>' +
    "<a class='replay' href='../'>Play</a>" + '<a href="#history">History</a>' + mark
  const source = new Map([['index.html', Buffer.from(links)]])
  const landing = stageIntroduction(source, true)
  assert.equal(landing.get('index.html').toString(), links.replaceAll('../', './play/'))
  assert.equal(stageIntroduction(source, false).get('index.html').toString(), links)
  assert.throws(() => checkIntroduction(landing), /Play must lead/)
  assert.throws(() => stageIntroduction(new Map([['index.html', Buffer.from(links.replace('../', '/'))]]), true),
    /Play must lead/)
})

test('only the named public repository can be a nonlocal link', () => {
  for (const link of [
    mark.replace('github.com/', 'github.com.example/'),
    mark.replace('FunPineapple/', 'Other/'),
    mark.replace('https://', 'http://'),
    mark.replace('https://', '//'),
    mark.replace(repo, repo + '?tracking=1'),
    mark.replace('_blank', '_self'),
    mark.replace('noopener', 'opener'),
    mark.replace('noreferrer', ''),
    mark.replace('Source on GitHub (opens in a new tab)', ''),
    mark + '<img src="' + repo + '/mark.png">',
    mark + '<script src="' + repo + '/mark.js"></script>',
  ]) assert.throws(() => check(link))
})
