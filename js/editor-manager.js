export default class EditorManager {
    constructor(stateManager, uiManager) {
        this.stateManager = stateManager;
        this.uiManager = uiManager;
        
        this.editorContainer = document.getElementById('editor-container');
        this.easyMDE = null;
        this.turndownService = new TurndownService({
            headingStyle: 'atx',
            codeBlockStyle: 'fenced'
        });
    }

    _cleanupInstance() {
        if (this.easyMDE) {
            this.easyMDE.toTextArea();
            this.easyMDE = null;
        }
    }

    destroyEditor() {
        this._cleanupInstance();
        this.editorContainer.innerHTML = '<div class="flex items-center justify-center h-full text-neutral-600">Select a file to begin editing</div>';
    }

    getSanitizedHtml() {
        if (!this.easyMDE) return null;
        
        const markdownContent = this.easyMDE.value();
        const htmlContent = this.easyMDE.markdown(markdownContent);
        return DOMPurify.sanitize(htmlContent);
    }

    initEditor(xhtmlContent, filePath) {
        this._cleanupInstance();
        
        this.editorContainer.innerHTML = '<textarea id="markdown-editor"></textarea>';
        
        let markdownContent;
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(xhtmlContent, 'application/xhtml+xml');
            const bodyContent = doc.body ? doc.body.innerHTML : xhtmlContent;
            markdownContent = this.turndownService.turndown(bodyContent);
        } catch (e) {
            console.error("Turndown conversion failed:", e);
            markdownContent = `\n${xhtmlContent}`;
            this.uiManager.showError('Could not convert to Markdown, showing raw content.');
        }

        this.easyMDE = new EasyMDE({
            element: document.getElementById('markdown-editor'),
            spellChecker: true,
            initialValue: markdownContent,
            status: false,
            toolbar: ['undo', 'redo', '|', 'bold', 'italic', 'heading', '|', 'quote', 'unordered-list', 'ordered-list', '|', 'link', 'image', '|', 'fullscreen', 'guide']
        });

        this.easyMDE.codemirror.on('change', () => {
            const sanitizedHtml = this.getSanitizedHtml();
            if (sanitizedHtml !== null) {
                this.stateManager.updateFileContent(filePath, sanitizedHtml);
                this.uiManager.updatePreview(sanitizedHtml);
            }
        });
    }
}