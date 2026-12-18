import { memo } from 'preact/compat';
import { useMemo } from 'preact/hooks';
import { renderMarkdown, splitBlocks } from '../lib/markdown';

const Block = memo(function Block({ text }: { text: string }) {
  // Inhalt ist durch DOMPurify bereinigt.
  return <div dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }} />;
});

/** Zeichnet Markdown blockweise: Beim Streamen wird nur der letzte Block neu gerendert. */
export function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => splitBlocks(text), [text]);
  return (
    <div class="md">
      {blocks.map((block, index) => (
        <Block key={index} text={block} />
      ))}
    </div>
  );
}
