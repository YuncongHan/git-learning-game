export interface ParsedCommand {
  tokens: string[];
  redirect?: {
    mode: 'overwrite' | 'append';
    target: string;
  };
  error?: string;
}

/**
 * Shell-like tokenizer supporting single/double quotes, backslash escapes,
 * and output redirection (`>` and `>>`).
 */
export function parseCommandLine(input: string): ParsedCommand {
  const trimmed = input.trim();
  if (!trimmed) return { tokens: [] };

  const rawTokens: Array<{ value: string; quoted: boolean }> = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let wasQuoted = false;

  const pushCurrent = () => {
    if (current.length > 0 || wasQuoted) {
      rawTokens.push({ value: current, quoted: wasQuoted });
      current = '';
      wasQuoted = false;
    }
  };

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];

    if (quote) {
      if (ch === '\\' && quote === '"' && i + 1 < trimmed.length) {
        const next = trimmed[i + 1];
        if (next === 'n') {
          current += '\n';
        } else {
          current += next;
        }
        i++;
      } else if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      wasQuoted = true;
      continue;
    }

    if (ch === '\\' && i + 1 < trimmed.length) {
      current += trimmed[i + 1];
      i++;
      continue;
    }

    if (/\s/.test(ch)) {
      pushCurrent();
      continue;
    }

    // Handle unquoted > or >> redirection operators
    if (ch === '>') {
      pushCurrent();
      if (trimmed[i + 1] === '>') {
        rawTokens.push({ value: '>>', quoted: false });
        i++;
      } else {
        rawTokens.push({ value: '>', quoted: false });
      }
      continue;
    }

    current += ch;
  }

  if (quote) {
    return {
      tokens: [],
      error: `语法错误：引号 ${quote} 未闭合，请检查命令格式。`,
    };
  }

  pushCurrent();

  // Extract redirection if present
  const redirIdx = rawTokens.findIndex(
    (t) => !t.quoted && (t.value === '>' || t.value === '>>'),
  );

  if (redirIdx !== -1) {
    const op = rawTokens[redirIdx].value;
    const targetToken = rawTokens[redirIdx + 1];
    if (!targetToken) {
      return {
        tokens: [],
        error: `语法错误：重定向符号 "${op}" 后缺少目标文件名。`,
      };
    }
    const tokens = rawTokens.slice(0, redirIdx).map((t) => t.value);
    return {
      tokens,
      redirect: {
        mode: op === '>>' ? 'append' : 'overwrite',
        target: targetToken.value,
      },
    };
  }

  return { tokens: rawTokens.map((t) => t.value) };
}
