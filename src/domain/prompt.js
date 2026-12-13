import {SCHEMA_VERSION} from './exams.js';

export function makePrompt({title,count,duration,correct,incorrect,extra,language,translations=[],pdf=false}) {
  const sample = {
    schemaVersion:SCHEMA_VERSION, id:'unique-exam-id', title, description:'Short test description',
    ...(language ? {language} : {}), durationMinutes:duration, marking:{correct,incorrect,unattempted:0},
    shuffleQuestions:false, shuffleOptions:false, questions:[{
      id:'q001', section:'Subject', topic:'Topic', difficulty:'moderate', type:'single_select',
      question:'Question text', options:[{id:'a',text:'Option A'},{id:'b',text:'Option B'}],
      correctAnswers:['a'], explanation:'Explain why the answer is correct.',
      optionExplanations:{a:'Independent explanation of option A',b:'Independent explanation of option B and why it does not fit'},
      ...(translations.length ? {translations:Object.fromEntries(translations.map(code => [code, {
        question:'Translated question', options:{a:'Translated option A',b:'Translated option B'}, explanation:'Translated reasoning',
        optionExplanations:{a:'Translated explanation of A',b:'Translated explanation of B'}
      }]))} : {})
    }]
  };
  const languageInstructions = translations.length
    ? `Use ${language || 'en'} for the original question content and add translations in ${translations.join(', ')}. Translate the full question, passage when present, every option, the explanation and independent option explanations. Keep the original option IDs in translation options. For language-subject questions set language to the original language code and languageLocked to true, and omit translations so the language being examined is preserved.`
    : language ? `Use ${language} for the original question content. When a question assesses another language, set its language and languageLocked fields and preserve its original wording.` : '';
  const pdfInstructions = pdf
    ? 'Provide the JSON as a separate file. Also supply two separate PDF files if file creation is available: a question paper with no solutions and an answer key with correct answers and explanations. Otherwise provide separately labeled, print-ready question paper and answer key documents. Keep all document output separate from the JSON.'
    : 'Return ONLY valid JSON (no Markdown).';
  return [
    `Create an exam titled ${title}. Generate exactly ${count} questions. Duration: ${duration} minutes (null means untimed). Marking: +${correct} correct, ${incorrect} incorrect, 0 skipped.`,
    extra ? `Test brief: ${extra}` : '',
    'Set description to a concise overview of the test, subjects and weightage. Use the brief to guide topic coverage and difficulty.',
    'Give each question a concise topic label. Reuse the same label for closely related questions so the mistake notebook can group them.',
    'Explain why the correct answer fits. For every option, include a self-contained explanation of what it means and whether it applies. For close distractors, name the distinction that makes them tempting and explain how to distinguish them under exam conditions.',
    'Keep IDs unique and use original option IDs in correctAnswers. Use Unicode or LaTeX inside $...$ (escape backslashes in JSON). References are optional and must be genuine. For numeric/integer questions omit options and correctAnswers, use correctValue (number) and optional tolerance (zero for integer). Supported types: single_select, multi_select, true_false (IDs true and false), numeric, integer, assertion_reason. Use passage for reading questions. Per-question marking overrides are optional.',
    languageInstructions, pdfInstructions,
    'Follow this JSON structure with original, verified questions:', JSON.stringify(sample,null,2)
  ].filter(Boolean).join('\n\n');
}
