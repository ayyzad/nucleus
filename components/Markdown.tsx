import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** Answers are written by a model that read outside pages, so no raw HTML and no images: an image would call another site. */
export const Markdown = ({ text }: { text: string }) => (
  <div className="md">
    <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={['img']} components={{
      a: ({ href, children }) => <a className="link" href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a>,
      table: ({ children }) => <div className="tw"><table>{children}</table></div>,
      h1: ({ children }) => <h3>{children}</h3>, h2: ({ children }) => <h3>{children}</h3>, h3: ({ children }) => <h3>{children}</h3>,
    }}>{text}</ReactMarkdown>
  </div>
);
