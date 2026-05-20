"use client";

import React, { useEffect, useId, useState } from "react";
import ReactMarkdown, { Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

function MermaidBlock({ code }: { code: string }) {
  const id = useId();
  const [svg, setSvg] = useState<string>("");
  const [error, setError] = useState<string>("");

  useEffect(() => {
    let active = true;
    setSvg("");
    setError("");

    const renderMermaid = async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          theme: "dark",
          securityLevel: "strict",
          fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, sans-serif",
        });
        const result = await mermaid.render(`mermaid-${id.replace(/:/g, "")}`, code);
        if (active) {
          setSvg(result.svg);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to render Mermaid diagram.");
        }
      }
    };

    void renderMermaid();

    return () => {
      active = false;
    };
  }, [code, id]);

  const fallbackText = code.trim();

  return (
    <figure className="md-mermaid">
      <div className="md-chart-head">
        <span className="md-chart-title">Mermaid Diagram</span>
        <span className="pill">mermaid</span>
      </div>
      {error ? (
        <pre className="md-mermaid-code">
          {fallbackText}
          {"\n\n"}
          Render error: {error}
        </pre>
      ) : svg ? (
        <div className="md-mermaid-svg" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <pre className="md-mermaid-code">
          {fallbackText}
        </pre>
      )}
    </figure>
  );
}

const markdownComponents: Components = {
  pre({ children }) {
    const child = React.Children.only(children);
    if (React.isValidElement<{ className?: string; children?: React.ReactNode }>(child)) {
      const language = /language-([\w-]+)/.exec(String(child.props.className ?? ""))?.[1];
      const text = String(child.props.children ?? "").replace(/\n$/, "");
      if (language === "xychart-beta") {
        return (
          <figure className="md-chart">
            <div className="md-chart-head">
              <span className="md-chart-title">Chart Block</span>
              <span className="pill">xychart-beta</span>
            </div>
            <pre className="md-chart-code">{text}</pre>
          </figure>
        );
      }
      if (language === "mermaid") {
        return <MermaidBlock code={text} />;
      }
    }
    return <pre className="md-code-block">{children}</pre>;
  },
  code({ inline, className, children, ...props }: any) {
    const language = /language-([\w-]+)/.exec(className || "")?.[1];
    if (!inline) {
      return <code className={`md-code-block ${language ? `language-${language}` : ""}`.trim()} {...props}>{children}</code>;
    }
    return (
      <code className={`md-inline-code ${className ?? ""}`.trim()} {...props}>
        {children}
      </code>
    );
  },
  table({ children }) {
    return <div className="md-table-wrap"><table>{children}</table></div>;
  },
  blockquote({ children }) {
    return <blockquote className="md-quote">{children}</blockquote>;
  },
  a({ href, children }) {
    return (
      <a href={href} target="_blank" rel="noreferrer">
        {children}
      </a>
    );
  },
};

export function MarkdownOutput({
  children,
  streaming = false,
  className = "",
}: {
  children: string;
  streaming?: boolean;
  className?: string;
}) {
  return (
    <div className={`md-output ${className}`.trim()}>
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]} components={markdownComponents}>
        {children}
      </ReactMarkdown>
      {streaming ? <span className="md-cursor" /> : null}
    </div>
  );
}
