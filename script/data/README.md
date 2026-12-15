# English word list

`english-words.txt` holds the four-letter-and-up lowercase words of the 50k most
common English words, from
[FrequencyWords](https://github.com/hermitdave/FrequencyWords) (`content/2018/en/en_50k.txt`).
It is build-time data for `script/generate-typo-guard.mjs`: typo repair must not
rewrite a real English word into a site word, and only English itself can tell
the two apart. The generated guard ships; this list does not.

`technical-words.txt` is a small supplement for English the frequency list
misses: it is a subtitles corpus, so technical terms and some inflections are
absent ("modal", "const", "statics"). It holds lowercase words, one per line,
authored here and read alongside the main list by the same generator. Add a
word when typo repair rewrites it into a site word; the guard only ships the
supplement words that actually collide, so extra entries cost nothing.

FrequencyWords is MIT licensed:

Copyright (c) 2016 Hermit Dave

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
