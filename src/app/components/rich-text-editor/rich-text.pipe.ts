import { Pipe, PipeTransform } from '@angular/core';

/**
 * Descriptions you saved before the editor existed are plain text with
 * line breaks. This turns them into paragraphs so they still display
 * correctly. Text that already contains HTML tags is returned unchanged.
 */
export function toRichHtml(value: string | null | undefined): string {
  if (!value) return '';

  if (/<\/?[a-z][\s\S]*>/i.test(value)) {
    return value;
  }

  const escaped = value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return escaped
    .split(/\n\s*\n/)
    .map(paragraph => `<p>${paragraph.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/**
 * Use where a description is shown:
 * <div class="rich-text" [innerHTML]="project.description | richText"></div>
 * Angular's [innerHTML] sanitises the result, so scripts are stripped.
 */
@Pipe({ name: 'richText', standalone: true })
export class RichTextPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return toRichHtml(value);
  }
}
