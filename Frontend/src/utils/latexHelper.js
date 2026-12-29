/**
 * Utility to normalize LaTeX equations for remark-math and KaTeX.
 * Protects code blocks, existing display math, and existing inline math first
 * so heuristic wrapping can never corrupt valid equations or span paragraphs.
 */
export const preprocessLatex = (content) => {
  if (!content || typeof content !== 'string') return '';

  const protectedBlocks = [];
  const protect = (str) => {
    const token = `@@FLORIX_PROTECTED_${protectedBlocks.length}@@`;
    protectedBlocks.push(str);
    return token;
  };

  let text = content;

  // 1. Protect fenced code blocks and inline code spans first
  text = text.replace(/```[\s\S]*?```/g, (m) => protect(m));
  text = text.replace(/`[^`\n]+`/g, (m) => protect(m));

  // 2. Escape currency dollars (e.g. $50, $10.99, $40,000) so remark-math does not mistake them for LaTeX
  text = text.replace(/(?<![\$\\])\$(?=\d)/g, '\\$');

  // 3. Convert snake_case identifiers wrapped in $ (e.g. $user_id$, $data_set$) to inline code backticks
  text = text.replace(/(?<![\$\\])\$([a-z][a-z0-9]+_[a-z0-9_]+)\$(?![\$])/g, (_, id) => protect(`\`${id}\``));

  // 4. Convert standard LaTeX block delimiters \[ ... \] to $$ ... $$ and protect them
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, (_, equation) =>
    protect(`\n\n$$\n${equation.trim()}\n$$\n\n`)
  );

  // 5. Convert standard LaTeX inline delimiters \( ... \) to $ ... $ and protect them
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, (_, equation) =>
    protect(`$${equation.trim()}$`)
  );

  // 6. Protect existing valid $$ ... $$ display math blocks before line-level heuristics run
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_, equation) => {
    const trimmed = equation.trim();
    if (!trimmed) return '';
    return protect(`\n\n$$\n${trimmed}\n$$\n\n`);
  });

  // 7. Protect existing single-line inline $ ... $ math expressions (never matching across newlines)
  text = text.replace(/(?<![\$\\])\$(?!\s)([^\n$]*?\S)\$/g, (m) => protect(m));

  // 8. Same-line missing opening $$ fix (e.g. "\frac{1}{N} \sum_{i=1}^{N} L_i$$" on one line)
  text = text.replace(
    /(^|\n)([ \t]*\\(?:frac|sum|int|prod|lim|sqrt|mathbf|mathcal|begin|alpha|beta|gamma|delta|epsilon|sigma|mu|theta|lambda|pi)[^\n$]*?)\$\$/g,
    (_, prefix, math) => `${prefix}${protect(`\n\n$$\n${math.trim()}\n$$\n\n`)}`
  );

  // 9. Auto-wrap standalone unprotected lines of LaTeX math (outside existing $$ / $ blocks)
  text = text.replace(
    /(^|\n)([ \t]*\\(?:frac|sum|int|prod|lim|sqrt|mathbf|mathcal|begin|alpha|beta|gamma|delta|epsilon|sigma|mu|theta|lambda|pi)[^\n$]+)(?=\n|$)/g,
    (_, prefix, mathLine) => `${prefix}${protect(`\n\n$$\n${mathLine.trim()}\n$$\n\n`)}`
  );

  // 10. Auto-wrap common unprotected inline Greek/math commands (e.g. (\mu) -> ($\mu$))
  text = text.replace(
    /(^|[\s\(\[\{])(\\(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega|Delta|Gamma|Theta|Lambda|Xi|Pi|Sigma|Phi|Psi|Omega|partial|nabla|infty|approx|pm|times|div|leq|geq|neq))([\s\)\],\}\.\?!;:]|$)/g,
    (_, before, cmd, after) => `${before}${protect(`$${cmd}$`)}${after}`
  );

  // 11. Restore protected blocks (in reverse order in case nested, though tokens are flat)
  for (let i = protectedBlocks.length - 1; i >= 0; i--) {
    text = text.replace(`@@FLORIX_PROTECTED_${i}@@`, () => protectedBlocks[i]);
  }

  return text;
};
