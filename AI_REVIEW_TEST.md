# AIレビュー動作テスト

Gemini PRレビューの動作確認用ファイルです。確認後にこのPRはマージせず閉じます。

```js
function monthlySaving(goal, current, months) {
  return (goal - current) / months;
}

const need = monthlySaving(45000000, 13339931, 0);
console.log(need);
```
