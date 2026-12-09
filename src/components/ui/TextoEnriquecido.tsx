import { Fragment } from 'react';
import { parseRichText } from '@/lib/textoEnriquecido';

export interface TextoEnriquecidoProps {
  text: string;
  linkClassName?: string;
}

export function TextoEnriquecido({
  text,
  linkClassName = 'text-teal-dark hover:text-navy font-bold underline decoration-teal/60 underline-offset-2 transition-colors',
}: TextoEnriquecidoProps) {
  const tokens = parseRichText(text);

  return (
    <>
      {tokens.map((token, idx) =>
        token.type === 'link' ? (
          <a key={`${token.exerciseId}-${idx}`} href={token.href} className={linkClassName}>
            {token.label}
          </a>
        ) : (
          <Fragment key={`txt-${idx}`}>{token.value}</Fragment>
        ),
      )}
    </>
  );
}
