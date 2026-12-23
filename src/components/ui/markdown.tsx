import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
/** Raw HTML in the source is not rendered. */
export const Prose = ({ children }: { children: string }) => <div className="prose"><Markdown remarkPlugins={[remarkGfm]}>{children}</Markdown></div>;
