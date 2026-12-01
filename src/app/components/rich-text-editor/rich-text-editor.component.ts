import {
  AfterViewInit,
  ChangeDetectorRef,
  Component,
  ElementRef,
  Input,
  OnDestroy,
  ViewChild,
  ViewEncapsulation,
  forwardRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';

import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import {
  Placeholder,
  CharacterCount
} from '@tiptap/extensions';

import { toRichHtml } from './rich-text.pipe';

@Component({
  selector: 'app-rich-text-editor',
  standalone: true,
  imports: [CommonModule, MatIconModule],
  templateUrl: './rich-text-editor.component.html',
  styleUrls: ['./rich-text-editor.component.css'],
  // None, because Tiptap creates elements Angular's scoped styles can't reach.
  // Every rule is prefixed with `.rte`.
  encapsulation: ViewEncapsulation.None,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RichTextEditorComponent),
      multi: true
    }
  ]
})
export class RichTextEditorComponent
  implements ControlValueAccessor, AfterViewInit, OnDestroy {

  @Input() placeholder = '';
  @Input() maxLength = 2000;
  @Input() ariaLabelledby = '';
  @Input() ariaLabel = '';
  @Input() minHeight = 220;

  @ViewChild('host', { static: true }) host!: ElementRef<HTMLElement>;

  editor?: Editor;
  focused = false;
  disabled = false;

  private pendingValue = '';
  private suppressChange = false;

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(private cdr: ChangeDetectorRef) {}

  // ------------------------------------------------------------------
  // Lifecycle
  // ------------------------------------------------------------------

  ngAfterViewInit(): void {
    this.editor = new Editor({
      element: this.host.nativeElement,
      content: this.pendingValue,
      editable: !this.disabled,
      extensions: [
        StarterKit.configure({
          heading: { levels: [1, 2, 3] },
          // `link` is only a StarterKit option in v3; ignored by v2.
          // When present, disables the built-in so our configured Link below
          // isn't a duplicate.
          ...({ link: false } as any)
        } as any),
        Link.configure({
          openOnClick: false,
          autolink: true,
          defaultProtocol: 'https',
          HTMLAttributes: {
            rel: 'noopener noreferrer nofollow',
            target: '_blank'
          }
        }),
        Placeholder.configure({ placeholder: this.placeholder }),
        CharacterCount.configure({ limit: this.maxLength })
      ],
      editorProps: {
        attributes: {
          role: 'textbox',
          'aria-multiline': 'true',
          ...(this.ariaLabelledby
            ? { 'aria-labelledby': this.ariaLabelledby }
            : {}),
          ...(this.ariaLabel ? { 'aria-label': this.ariaLabel } : {})
        }
      },
      onUpdate: ({ editor }) => {
        if (this.suppressChange) return;
        this.onChange(editor.isEmpty ? '' : editor.getHTML());
      },
      onFocus: () => {
        this.focused = true;
        this.cdr.markForCheck();
      },
      onBlur: () => {
        this.focused = false;
        this.onTouched();
        this.cdr.markForCheck();
      },
      onSelectionUpdate: () => this.cdr.markForCheck(),
      onTransaction: () => this.cdr.markForCheck()
    });

    this.cdr.detectChanges();
  }

  ngOnDestroy(): void {
    this.editor?.destroy();
  }

  // ------------------------------------------------------------------
  // ControlValueAccessor
  // ------------------------------------------------------------------

  writeValue(value: string | null): void {
    const html = toRichHtml(value);

    if (!this.editor) {
      this.pendingValue = html;
      return;
    }

    const current = this.editor.getHTML();
    if (current === html) return;

    // Guard against the editor echoing the write back into the form.
    // The object form is Tiptap v3; v2 ignores the object and emits, but
    // suppressChange prevents the feedback loop either way.
    this.suppressChange = true;
    (this.editor.commands as any).setContent(html, { emitUpdate: false });
    this.suppressChange = false;
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
    this.editor?.setEditable(!isDisabled);
    this.cdr.markForCheck();
  }

  // ------------------------------------------------------------------
  // Counters
  // ------------------------------------------------------------------

  get characterCount(): number {
    const cc = (this.editor?.storage as any)?.characterCount;
    return typeof cc?.characters === 'function' ? cc.characters() : 0;
  }

  get wordCount(): number {
    const cc = (this.editor?.storage as any)?.characterCount;
    return typeof cc?.words === 'function' ? cc.words() : 0;
  }

  get nearLimit(): boolean {
    return this.maxLength > 0 && this.characterCount >= this.maxLength * 0.9;
  }

  get atLimit(): boolean {
    return this.maxLength > 0 && this.characterCount >= this.maxLength;
  }

  // ------------------------------------------------------------------
  // State queries used by the toolbar
  // ------------------------------------------------------------------

  isActive(name: string, attributes?: Record<string, unknown>): boolean {
    return this.editor?.isActive(name, attributes) ?? false;
  }

  get canUndo(): boolean {
    return this.editor?.can().undo() ?? false;
  }

  get canRedo(): boolean {
    return this.editor?.can().redo() ?? false;
  }

  // ------------------------------------------------------------------
  // Toolbar commands
  // ------------------------------------------------------------------

  toggleHeading(level: 1 | 2 | 3): void {
    this.editor?.chain().focus().toggleHeading({ level }).run();
  }

  toggleBold(): void {
    this.editor?.chain().focus().toggleBold().run();
  }

  toggleItalic(): void {
    this.editor?.chain().focus().toggleItalic().run();
  }

  toggleStrike(): void {
    this.editor?.chain().focus().toggleStrike().run();
  }

  toggleCode(): void {
    this.editor?.chain().focus().toggleCode().run();
  }

  toggleCodeBlock(): void {
    this.editor?.chain().focus().toggleCodeBlock().run();
  }

  toggleBlockquote(): void {
    this.editor?.chain().focus().toggleBlockquote().run();
  }

  toggleBulletList(): void {
    this.editor?.chain().focus().toggleBulletList().run();
  }

  toggleOrderedList(): void {
    this.editor?.chain().focus().toggleOrderedList().run();
  }

  setHorizontalRule(): void {
    this.editor?.chain().focus().setHorizontalRule().run();
  }

  undo(): void {
    this.editor?.chain().focus().undo().run();
  }

  redo(): void {
    this.editor?.chain().focus().redo().run();
  }

  clearFormatting(): void {
    this.editor?.chain().focus().unsetAllMarks().clearNodes().run();
  }

  setLink(): void {
    if (!this.editor) return;

    const previous = this.editor.getAttributes('link')['href'] as
      | string
      | undefined;

    const input = window.prompt(
      'Link address (leave empty to remove)',
      previous ?? 'https://'
    );
    if (input === null) return;

    const url = input.trim();
    const chain = this.editor.chain().focus().extendMarkRange('link');

    if (url === '') {
      chain.unsetLink().run();
      return;
    }

    // Scheme guard — reject anything that could execute code.
    if (/^\s*(javascript|data|vbscript):/i.test(url)) {
      window.alert('That link scheme is not allowed.');
      return;
    }

    chain.setLink({ href: url }).run();
  }

  /** Prevents the toolbar button from stealing focus/selection from the editor. */
  keepFocus(event: MouseEvent): void {
    event.preventDefault();
  }
}