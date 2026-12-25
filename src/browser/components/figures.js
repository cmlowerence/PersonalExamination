import {esc} from './html.js';
import {languageAttribute} from './language-picker.js';

export const figureURL = ({mimeType,base64}) => `data:${mimeType};base64,${base64}`;

export function figureHTML(figure, {translation, language, original} = {}) {
  const text = translation?.figureText?.[figure.id];
  const alt = text?.alt ?? figure.alt;
  const caption = text?.caption || figure.caption;
  return `<span class="question-figure"><img loading="lazy" decoding="async" src="${esc(figureURL(figure))}" alt="${esc(alt)}"${languageAttribute(text?.alt ? language : original)}>
    ${caption ? `<span class="figure-caption math" dir="auto"${languageAttribute(text?.caption ? language : original)}>${esc(caption)}</span>` : ''}</span>`;
}

export function figuresHTML(question, placement, wording, optionId) {
  return (question.figures ?? []).filter(figure => figure.placement === placement &&
    (placement !== 'option' || figure.optionId === optionId)).map(figure => figureHTML(figure,wording)).join('');
}

export async function assertDecodableFigures(questions) {
  for (const question of questions) {
    for (const figure of question.figures ?? []) {
      const image = new Image();
      image.src = figureURL(figure);
      try { await image.decode(); }
      catch { throw Error(`Question ${question.id}, figure ${figure.id}: the image cannot be decoded. Replace it with a valid image.`); }
    }
  }
}
