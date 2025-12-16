// content.js

// ----------------------
// 1. 基础工具与提示框
// ----------------------
const toast = document.createElement('div');
toast.id = 'latex-copy-toast';
document.body.appendChild(toast);

function showToast(message) {
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 2000);
}

// ----------------------
// 2. LaTeX 提取与类型判断 (核心升级)
// ----------------------

// 判断公式是否为块级元素 (Display Mode)
function isBlockMath(element) {
    // 1. MathJax 3 (AI Studio 常用)
    // <mjx-container display="true"> 为块级，display="false" 为行内
    if (element.tagName.toLowerCase() === 'mjx-container') {
        return element.getAttribute('display') === 'true';
    }
    
    // 2. KaTeX
    // 块级通常有 .katex-display 类
    if (element.classList.contains('katex-display') || element.closest('.katex-display')) {
        return true;
    }
    
    // 3. MathJax 2 / 其他
    if (element.classList.contains('MathJax_Display')) {
        return true;
    }

    // 默认视为行内
    return false;
}

function getLatexFromElement(element) {
    let tex = null;

    // KaTeX
    if (element.tagName.toLowerCase() === 'annotation' && element.getAttribute('encoding') === 'application/x-tex') {
        tex = element.textContent;
    } else {
        const katexAnnotation = element.querySelector('annotation[encoding="application/x-tex"]');
        if (katexAnnotation) tex = katexAnnotation.textContent;
    }

    // MathJax
    if (!tex) {
        const mathJaxContainer = element.closest('mjx-container') || element.closest('.MathJax');
        if (mathJaxContainer) {
            const dataTex = mathJaxContainer.getAttribute('data-tex') || mathJaxContainer.getAttribute('data-original-tex');
            const ariaLabel = mathJaxContainer.getAttribute('aria-label');
            if (dataTex) tex = dataTex;
            else if (ariaLabel) tex = ariaLabel;
        }
    }

    // 兜底 data-tex
    if (!tex && element.hasAttribute('data-tex')) {
        tex = element.getAttribute('data-tex');
    }
    
    // 向上查找
    if (!tex) {
        const parentKatex = element.closest('.katex');
        if (parentKatex) {
            const annotation = parentKatex.querySelector('annotation[encoding="application/x-tex"]');
            if (annotation) tex = annotation.textContent;
        }
    }

    return tex ? tex.trim() : null;
}


// ----------------------
// 3. HTML 转 Markdown 引擎 (智能定界符版)
// ----------------------
function htmlToMarkdown(element) {
    let clone = element.cloneNode(true);
    
    // Step 1: 优先处理数学公式
    const mathSelector = 'mjx-container, .katex, .MathJax';
    const mathElements = clone.querySelectorAll(mathSelector);
    
    mathElements.forEach(mathEl => {
        const tex = getLatexFromElement(mathEl);
        if (tex) {
            const isBlock = isBlockMath(mathEl);
            const delimiter = isBlock ? '$$' : '$'; // 智能选择定界符
            
            // 替换为文本节点
            mathEl.replaceWith(document.createTextNode(` ${delimiter}${tex}${delimiter} `));
        }
    });

    // Step 2: 处理换行
    const blockElements = clone.querySelectorAll('p, div, br, h1, h2, h3, h4, h5, h6, li');
    blockElements.forEach(el => {
        el.after(document.createTextNode('\n'));
    });

    // Step 3: 处理代码块 (Pre)
    const codeBlocks = clone.querySelectorAll('pre');
    codeBlocks.forEach(pre => {
        const textContent = pre.textContent.trim();
        
        // 检查是否是被我们处理过的纯公式 (以 $ 或 $$ 开头结尾)
        // 增加正则判断更稳健
        const isPureMath = /^(\$\$?)(.*)(\1)$/s.test(textContent);
        
        if (isPureMath) {
             pre.replaceWith(document.createTextNode(`${textContent}`));
             return;
        }

        const code = pre.querySelector('code') || pre;
        let lang = '';
        const classList = code.className || '';
        const match = classList.match(/language-(\w+)/);
        if (match) lang = match[1];

        const mdCode = `\n\`\`\`${lang}\n${code.textContent}\n\`\`\`\n`;
        pre.replaceWith(document.createTextNode(mdCode));
    });

    // Step 4: 处理行内代码 (Code)
    const inlineCodes = clone.querySelectorAll('code');
    inlineCodes.forEach(code => {
        if(code.closest('pre')) return; 
        
        const textContent = code.textContent.trim();
        const isPureMath = /^(\$\$?)(.*)(\1)$/s.test(textContent);

        if (isPureMath) {
            code.replaceWith(document.createTextNode(` ${textContent} `));
        } else {
            code.replaceWith(document.createTextNode(`\`${code.textContent}\``));
        }
    });

    // Step 5: 常规 Markdown
    ['h1','h2','h3','h4','h5','h6'].forEach((tag, index) => {
        const headers = clone.querySelectorAll(tag);
        headers.forEach(header => {
            const prefix = '#'.repeat(index + 1) + ' ';
            header.replaceWith(document.createTextNode(`\n${prefix}${header.textContent}\n`));
        });
    });

    const bolds = clone.querySelectorAll('strong, b');
    bolds.forEach(b => {
        b.replaceWith(document.createTextNode(`**${b.textContent}**`));
    });

    const listItems = clone.querySelectorAll('li');
    listItems.forEach(li => {
        li.replaceWith(document.createTextNode(`- ${li.textContent}`));
    });

    const links = clone.querySelectorAll('a');
    links.forEach(a => {
        const text = a.textContent;
        const href = a.getAttribute('href');
        if (href) {
            a.replaceWith(document.createTextNode(`[${text}](${href})`));
        }
    });

    let text = clone.textContent;
    text = text.replace(/\n\s*\n\s*\n/g, '\n\n').trim();
    
    return text;
}


// ----------------------
// 4. 注入复制按钮逻辑
// ----------------------
const COPY_ICON = `
<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
</svg>
`;

function addCopyButtons() {
    const messageContainers = document.querySelectorAll('.ms-message-content, .turn-content, .user-turn, .model-turn');

    messageContainers.forEach(container => {
        if (container.querySelector('.ai-studio-copy-btn')) return;
        if (container.classList.contains('has-copy-btn')) return;
        if (container.innerText.trim().length === 0) return;

        container.classList.add('has-copy-btn');

        const btn = document.createElement('button');
        btn.className = 'ai-studio-copy-btn';
        btn.innerHTML = COPY_ICON;
        btn.title = "复制为 Markdown";

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            try {
                const markdown = htmlToMarkdown(container);
                navigator.clipboard.writeText(markdown).then(() => {
                    showToast('✅ 已复制 Markdown');
                });
            } catch (err) {
                console.error(err);
                showToast('❌ 复制失败');
            }
        });

        container.insertBefore(btn, container.firstChild);
    });
}

const observer = new MutationObserver((mutations) => {
    addCopyButtons();
});

observer.observe(document.body, {
    childList: true,
    subtree: true
});

setTimeout(addCopyButtons, 1000);


// ----------------------
// 5. 单个公式点击监听 (适配 $ 和 $$)
// ----------------------
document.addEventListener('click', (event) => {
    const target = event.target;
    if (target.closest('.ai-studio-copy-btn')) return;

    const mathSelector = 'mjx-container, .katex, .MathJax, .MathJax_Preview';
    const mathElement = target.closest(mathSelector);

    if (mathElement) {
        event.preventDefault();
        event.stopPropagation();
        
        const latex = getLatexFromElement(mathElement);
        
        if (latex) {
            // 判断是行内还是块级
            const isBlock = isBlockMath(mathElement);
            const delimiter = isBlock ? '$$' : '$';
            const formattedLatex = `${delimiter}${latex}${delimiter}`;
            
            navigator.clipboard.writeText(formattedLatex).then(() => {
                showToast('✅ 公式已复制');
            }).catch(err => {
                console.error(err);
                showToast('❌ 复制失败');
            });
        }
    }
}, true);

console.log('AI Studio Helper loaded (Smart Delimiter Support).');