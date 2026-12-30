import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { HeadRow, Row, Table } from './Table';

/** Answers are written by a model that read outside pages, so no raw HTML and no images: an image would call another site. */
export const Markdown = ({ text, report }: { text: string; /** A page of its own: tables take the whole width and show every word. */ report?: boolean }) => (
  <div className={report ? 'md report' : 'md'}>
    <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={['img']} components={{
      a: ({ href, children }) => <a className="link" href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a>,
      table: ({ children }) => <Table scroll>{children}</Table>,
      tr: ({ children, node }) => (node?.children.some(c => c.type === 'element' && c.tagName === 'th') ? <HeadRow>{children}</HeadRow> : <Row>{children}</Row>),
      h1: ({ children }) => <h3>{children}</h3>, h2: ({ children }) => <h3>{children}</h3>, h3: ({ children }) => <h3>{children}</h3>,
    }}>{text}</ReactMarkdown>
  </div>
);
