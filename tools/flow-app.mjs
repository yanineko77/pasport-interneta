#!/usr/bin/env node
// flow-app.mjs — сценарий для tools/netzero.mjs: пройти экзамен и получить паспорт.
// Печатает JSON с итогом, чтобы CI мог проверить, что паспорт действительно собрался.
//
//   ACTION_JS="$(node tools/flow-app.mjs)" node tools/netzero.mjs site/dist/index.html
const action = `(async () => {
  const $ = (id) => document.getElementById(id);
  $('surname').value = 'Тестов';
  $('names').value = 'Тест Тестович';
  $('dob').value = '2000-01-01';
  $('country').value = 'RU';
  $('since').value = '2015';
  $('country').dispatchEvent(new Event('change'));
  const exam = PassportEngine.buildExam(PASSPORT_DATA, {surname: 'Тестов', names: 'Тест', dob: '2000-01-01', country: 'RU'});
  exam.questions.forEach((q, i) => {
    const el = document.querySelector('input[name="q' + i + '"][value="' + q.c + '"]');
    if (el) el.checked = true;
  });
  $('submit').click();
  await new Promise((r) => setTimeout(r, 500));
  const d = $('preview').contentDocument;
  return JSON.stringify({
    shown: $('result').style.display,
    pages: d ? d.querySelectorAll('.page').length : 0,
    stamps: d ? d.querySelectorAll('.stamp').length : 0,
    placeholders: d ? d.documentElement.innerHTML.includes('{{') : null,
    number: $('t-number').textContent
  });
})()`;
process.stdout.write(action);
