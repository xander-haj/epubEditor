export default class CssEditor {
    constructor(container, stateManager, uiManager) {
        this.container = container;
        this.stateManager = stateManager;
        this.uiManager = uiManager;
        this.currentFilePath = null;
        this.parsedCss = null;

        this.container.addEventListener('input', this.handleInputChange.bind(this));
    }

    parseCss(cssText) {
        const parsed = [];
        const ruleRegex = new RegExp('([^{]+){([^}]+)}', 'g');
        let match;
        while ((match = ruleRegex.exec(cssText)) !== null) {
            const selector = match[1].trim();
            const rulesText = match[2].trim();
            if (!selector || !rulesText) continue;

            const rules = rulesText.split(';').map(rule => {
                const parts = rule.split(':');
                if (parts.length < 2) return null;
                const property = parts[0].trim();
                const value = parts.slice(1).join(':').trim();
                return { property, value };
            }).filter(r => r && r.property && r.value);

            if (rules.length > 0) {
                parsed.push({ selector, rules });
            }
        }
        return parsed;
    }

    generateCss(parsedObject) {
        return parsedObject.map(block => {
            const rules = block.rules.map(rule => `    ${rule.property}: ${rule.value};`).join('\n');
            return `${block.selector} {\n${rules}\n}`;
        }).join('\n\n');
    }

    renderEditor(filePath, cssText) {
        this.currentFilePath = filePath;
        this.parsedCss = this.parseCss(cssText);
        
        this.container.innerHTML = '';
        const wrapper = document.createElement('div');
        wrapper.className = 'p-4 space-y-6 h-full overflow-y-auto';

        if (this.parsedCss.length === 0) {
            wrapper.innerHTML = `<div class="text-neutral-500 p-4">Could not parse CSS properties from this file. A raw text editor will be implemented in a future update.</div>`;
            this.container.appendChild(wrapper);
            return;
        }

        this.parsedCss.forEach((block, blockIndex) => {
            const section = document.createElement('div');
            section.className = 'p-4 rounded-lg glass-ui border border-neutral-700';

            const header = document.createElement('h3');
            header.className = 'text-lg font-semibold text-sky-400 mb-4 pb-2 border-b border-neutral-700 font-mono';
            header.textContent = block.selector;
            section.appendChild(header);

            const grid = document.createElement('div');
            grid.className = 'grid grid-cols-1 md:grid-cols-2 gap-4';

            block.rules.forEach((rule, ruleIndex) => {
                const formGroup = document.createElement('div');
                formGroup.className = 'flex flex-col';

                const label = document.createElement('label');
                label.className = 'text-sm text-neutral-400 mb-1 font-mono';
                label.textContent = rule.property;
                formGroup.appendChild(label);

                const input = this.createInputForRule(rule, blockIndex, ruleIndex);
                formGroup.appendChild(input);

                grid.appendChild(formGroup);
            });

            section.appendChild(grid);
            wrapper.appendChild(section);
        });

        this.container.appendChild(wrapper);
    }

    createInputForRule(rule, blockIndex, ruleIndex) {
        const inputClasses = 'w-full p-2 rounded-md bg-neutral-800 border border-neutral-700 focus:ring-2 focus:ring-sky-500 focus:border-sky-500 outline-none text-neutral-200';
        let input;
        const property = rule.property.toLowerCase();

        if (property.includes('color')) {
            input = document.createElement('input');
            input.type = 'color';
            input.value = this.standardizeColor(rule.value);
            input.className = `${inputClasses} h-10 p-1`;
        } else {
            input = document.createElement('input');
            input.type = 'text';
            input.value = rule.value;
            input.className = inputClasses;
        }
        
        input.dataset.blockIndex = blockIndex;
        input.dataset.ruleIndex = ruleIndex;

        return input;
    }

    standardizeColor(colorStr) {
        if (colorStr.startsWith('#')) {
            if (colorStr.length === 4) {
                return `#${colorStr[1]}${colorStr[1]}${colorStr[2]}${colorStr[2]}${colorStr[3]}${colorStr[3]}`;
            }
            return colorStr;
        }
        
        const ctx = document.createElement('canvas');
        ctx.width = 1;
        ctx.height = 1;
        const context = ctx.getContext('2d');
        context.fillStyle = colorStr;
        return context.fillStyle;
    }

    handleInputChange(event) {
        const input = event.target;
        const { blockIndex, ruleIndex } = input.dataset;

        if (blockIndex === undefined || ruleIndex === undefined) return;
        
        const blockIdx = parseInt(blockIndex, 10);
        const ruleIdx = parseInt(ruleIndex, 10);

        if (isNaN(blockIdx) || isNaN(ruleIdx)) return;
        
        this.parsedCss[blockIdx].rules[ruleIdx].value = input.value;

        const newCssText = this.generateCss(this.parsedCss);
        
        this.stateManager.updateFileContent(this.currentFilePath, newCssText);
        
        this.uiManager.refreshPreview();
    }
}
