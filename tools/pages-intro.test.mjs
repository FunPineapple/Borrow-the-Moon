import assert from 'node:assert/strict'
import test from 'node:test'
import { checkIntroduction } from './pages-intro.mjs'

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
