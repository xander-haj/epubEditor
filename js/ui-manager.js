export default class UIManager {
    constructor() {
        this.dropZone = document.getElementById('drop-zone');
        this.mainUI = document.getElementById('main-ui');
        this.sidebarTabs = document.querySelectorAll('.sidebar-tab');
        this.sidebarPanelsContainer = document.getElementById('sidebar-tab-panels');
        this.editorViewTabs = document.querySelectorAll('.view-tab');
        this.editorViewPanels = document.querySelectorAll('[data-view-panel]');
        this.toastContainer = document.getElementById('toast-container');
        this.bookTitle = document.getElementById('book-title');
        this.bookCover = document.getElementById('book-cover');
        this.htmlList = document.getElementById('html-list');
        this.cssList = document.getElementById('css-list');
        this.imagesList = document.getElementById('images-list');
        this.metadataForm = document.getElementById('metadata-form');
        this.previewFrame = document.getElementById('preview-frame');
        this.currentFilePath = document.getElementById('current-file-path');
        this.editorContainer = document.getElementById('editor-container');
        this.menuToggle = document.getElementById('menu-toggle');
        this.sideMenu = document.getElementById('side-menu');
        this.menuOverlay = document.getElementById('menu-overlay');

        this.editorManager = null;
        this.stateManager = null;
        this.cssEditor = null;
        this.imageEditor = null;
        this.metadataEditor = null;
        this.epubBuilder = null;
        this.saveButtonListenerAttached = false;
        
        this._bindMenuToggle();
        this._bindKeyboardShortcuts();
    }
    
    setDependencies(editorManager, stateManager, cssEditor, imageEditor, metadataEditor, epubBuilder) {
        this.editorManager = editorManager;
        this.stateManager = stateManager;
        this.cssEditor = cssEditor;
        this.imageEditor = imageEditor;
        this.metadataEditor = metadataEditor;
        this.epubBuilder = epubBuilder;
        
        if (!this.saveButtonListenerAttached) {
           this._bindSaveButton();
        }
    }

    _bindSaveButton() {
        const saveButton = document.querySelector('header .btn-primary');
        if (!saveButton) return;

        saveButton.addEventListener('click', async () => {
            if (!this.stateManager || !this.epubBuilder || !this.stateManager.getState().book) {
                this.showError('No EPUB loaded or application not ready.');
                return;
            }

            this.showToast('Saving EPUB...', 'info', 20000);

            try {
                const activeFile = this.stateManager.getState().ui.activeFile;
                if (this.editorManager && this.editorManager.easyMDE && activeFile && this.stateManager.getState().book.files.html.some(f => f.path === activeFile)) {
                    const editorHtml = this.editorManager.getSanitizedHtml();
                    if (editorHtml !== null) {
                        this.stateManager.updateFileContent(activeFile, editorHtml);
                    }
                }
                
                await this.epubBuilder.buildEpub(this.stateManager.getState());
                
                const savingToast = Array.from(this.toastContainer.children).find(t => t.textContent.includes('Saving EPUB...'));
                if (savingToast) savingToast.remove();

                this.showToast('EPUB saved successfully!', 'success');
            } catch (error) {
                console.error('Failed to save EPUB:', error);
                const savingToast = Array.from(this.toastContainer.children).find(t => t.textContent.includes('Saving EPUB...'));
                if (savingToast) savingToast.remove();
                this.showError('Failed to save EPUB. Check console for details.');
            }
        });
        this.saveButtonListenerAttached = true;
    }

    _bindMenuToggle() {
        if (!this.menuToggle || !this.sideMenu || !this.menuOverlay) return;
        const toggle = () => {
            this.sideMenu.classList.toggle('open');
            this.menuOverlay.classList.toggle('hidden');
        };
        this.menuToggle.addEventListener('click', toggle);
        this.menuOverlay.addEventListener('click', toggle);
    }
    
    _bindKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            if (e.metaKey || e.ctrlKey) {
                switch (e.key.toLowerCase()) {
                    case 's':
                        e.preventDefault();
                        document.querySelector('header .btn-primary')?.click();
                        break;
                    case 'p':
                        e.preventDefault();
                        const currentViewIsEditor = document.querySelector('.view-tab[data-view="editor"]').classList.contains('active');
                        this.setActiveEditorView(currentViewIsEditor ? 'preview' : 'editor');
                        break;
                }
            }
        });
    }
    
    showDropZoneForRestore(bookTitle) {
        this.showDropZone();
        const titleEl = this.dropZone.querySelector('h1');
        const pEl = this.dropZone.querySelector('p');
        if (titleEl) titleEl.textContent = 'Restore Session';
        if (pEl) pEl.innerHTML = `Please re-drop <strong>${bookTitle}</strong> to continue where you left off.`;
    }

    showEditorUI() {
        this.dropZone.classList.add('hidden');
        this.mainUI.classList.remove('hidden');
        this.mainUI.classList.add('flex');
    }

    showDropZone() {
        this.mainUI.classList.add('hidden');
        this.mainUI.classList.remove('flex');
        this.dropZone.classList.remove('hidden');
        this.dropZone.innerHTML = `
            <div class="w-full max-w-2xl text-center p-8 border-2 border-dashed border-neutral-700 rounded-2xl">
                <div class="flex justify-center mb-6">
                    <i data-lucide="book-down" class="w-16 h-16 text-neutral-500"></i>
                </div>
                <h1 class="text-3xl font-bold text-neutral-100">EPUB Editor</h1>
                <p class="mt-2 text-lg text-neutral-400">Drag and drop an .epub file here to begin editing.</p>
            </div>`;
        lucide.createIcons();
    }
    
    showLoading(message) {
        this.dropZone.innerHTML = `
            <div class="w-full max-w-2xl text-center p-8">
                <div class="flex justify-center mb-6 animate-spin">
                    <i data-lucide="loader-2" class="w-16 h-16 text-neutral-500"></i>
                </div>
                <p class="mt-2 text-lg text-neutral-400">${message}</p>
            </div>
        `;
        lucide.createIcons();
        this.dropZone.classList.remove('hidden');
        this.mainUI.classList.add('hidden');
    }

    setActiveSidebarTab(tabName) {
        this.sidebarTabs.forEach(tab => {
            const isTarget = tab.dataset.tab === tabName;
            tab.classList.toggle('active', isTarget);
            tab.setAttribute('aria-selected', String(isTarget));
        });
        this.sidebarPanelsContainer.querySelectorAll('[data-panel]').forEach(panel => panel.classList.toggle('hidden', panel.dataset.panel !== tabName));
        
        if (this.editorManager) {
            this.editorManager.destroyEditor();
        }
        this.editorContainer.innerHTML = '<div class="flex items-center justify-center h-full text-neutral-600">Select a file from the list to view or edit.</div>';

        document.querySelectorAll('.file-list li').forEach(item => item.classList.remove('active'));
        this.currentFilePath.textContent = '';
        if (this.stateManager) {
            this.stateManager.setActiveFile(null);
        }
        
        if (tabName === 'metadata') {
            this.handleMetadataSelect();
        }
        
        if (window.innerWidth < 769 && this.sideMenu.classList.contains('open')) {
            this.sideMenu.classList.remove('open');
            this.menuOverlay.classList.add('hidden');
        }

        console.log(`Switched to sidebar tab: ${tabName}`);
    }

    setActiveEditorView(viewName) {
        this.editorViewTabs.forEach(tab => {
            const isTarget = tab.dataset.view === viewName;
            tab.classList.toggle('active', isTarget);
            tab.setAttribute('aria-selected', String(isTarget));
        });
        this.editorViewPanels.forEach(panel => panel.classList.toggle('hidden', panel.dataset.viewPanel !== viewName));
        console.log(`Switched to editor view: ${viewName}`);
    }

    updateBookInfo(book) {
        const metadata = book.metadata || {};
        this.bookTitle.textContent = metadata.title || book.title || 'Untitled Book';
        if (book.coverUrl) {
            this.bookCover.src = book.coverUrl;
            this.bookCover.classList.remove('hidden');
        } else {
            this.bookCover.classList.add('hidden');
        }
    }

    updateFileLists(book) {
        this._populateList(this.htmlList, book.files.html);
        this._populateList(this.cssList, book.files.css);
        this._populateImageList(this.imagesList, book.files.images, book.zip);
        this._populateMetadataForm(this.metadataForm, book.metadata);
    }
    
    addFileClickListeners() {
        this.sidebarPanelsContainer.addEventListener('click', async (e) => {
            const item = e.target.closest('li[data-path]');
            if (!item) return;

            if (window.innerWidth < 769 && this.sideMenu.classList.contains('open')) {
                this.sideMenu.classList.remove('open');
                this.menuOverlay.classList.add('hidden');
            }

            const filePath = item.dataset.path;
            const listId = item.closest('.file-list')?.id;

            document.querySelectorAll('.file-list li').forEach(el => el.classList.remove('active'));
            item.classList.add('active');

            if (listId === 'html-list') {
                this.handleHtmlFileSelect(filePath);
            } else if (listId === 'css-list') {
                this.handleCssFileSelect(filePath);
            } else if (listId === 'images-list') {
                this.handleImageFileSelect(filePath);
            }
        });
    }

    async getFileContent(filePath) {
        const state = this.stateManager.getState();
        if (state.unsavedContent[filePath] !== undefined) {
            return state.unsavedContent[filePath];
        }
        
        const zip = state.book.zip;
        if (!zip) { 
            this.showError('EPUB file data is not available. Please re-load the file.');
            throw new Error('EPUB not loaded.');
        }

        const file = zip.file(filePath);
        if (!file) throw new Error(`File not found: ${filePath}`);

        return file.async('string');
    }

    async handleHtmlFileSelect(filePath) {
        if (!this.stateManager || !this.editorManager) return;
        
        try {
            const content = await this.getFileContent(filePath);
            
            this.stateManager.setActiveFile(filePath);
            this.currentFilePath.textContent = filePath;
            
            this.setActiveEditorView('editor');
            this.editorManager.initEditor(content, filePath);
            this.showToast('File converted for editing', 'info', 3000);
            this.updatePreview(this.editorManager.getSanitizedHtml(), filePath);

        } catch (error) {
            console.error('Error selecting HTML file:', error);
            if (!error.message.includes('EPUB not loaded')) {
               this.showError(error.message);
            }
        }
    }

    async handleCssFileSelect(filePath) {
        if (!this.stateManager || !this.cssEditor || !this.editorManager) return;

        try {
            this.editorManager.destroyEditor();

            const content = await this.getFileContent(filePath);

            this.stateManager.setActiveFile(filePath);
            this.currentFilePath.textContent = filePath;

            this.setActiveEditorView('editor');
            this.cssEditor.renderEditor(filePath, content);
            
            this.refreshPreview(); 

        } catch (error) {
            console.error('Error selecting CSS file:', error);
            if (!error.message.includes('EPUB not loaded')) {
               this.showError(error.message);
            }
        }
    }

    async handleImageFileSelect(filePath) {
        if (!this.stateManager || !this.imageEditor) return;

        try {
            this.editorManager.destroyEditor();
            this.stateManager.setActiveFile(filePath);
            this.currentFilePath.textContent = filePath;
            
            this.setActiveEditorView('editor');
            await this.imageEditor.renderEditor(filePath);
        } catch (error) {
            console.error('Error selecting Image file:', error);
            if (!error.message.includes('EPUB not loaded')) {
               this.showError(error.message);
            }
        }
    }
    
    handleMetadataSelect() {
        if (!this.stateManager || !this.metadataEditor) return;

        this.editorManager.destroyEditor();
        const opfPath = this.stateManager.getState().book.opfPath;
        this.stateManager.setActiveFile(opfPath);
        this.currentFilePath.textContent = "Book Metadata";

        this.setActiveEditorView('editor');
        this.metadataEditor.renderEditor();
    }

    async refreshPreview() {
        if (!this.stateManager) return;

        const state = this.stateManager.getState();
        const activeFile = state.ui.activeFile;
        let htmlContent = '<p class="p-4 text-center text-neutral-500">Select an HTML file to see a preview.</p>';
        let activeHtmlFile = null;

        const htmlFiles = state.book.files.html;
        if (htmlFiles && htmlFiles.length > 0) {
            const currentActiveFileIsHtml = htmlFiles.some(f => f.path === activeFile);

            if (currentActiveFileIsHtml) {
                 activeHtmlFile = activeFile;
            } else {
                 activeHtmlFile = state.book.spine[0] ? state.book.manifest[state.book.spine[0]].path : htmlFiles[0]?.path;
            }

            if (activeHtmlFile) {
                htmlContent = await this.getFileContent(activeHtmlFile).catch(() => '<p>Error loading content.</p>');
            }
        }
        
        this.updatePreview(htmlContent, activeHtmlFile);
    }
    
    // FIX: A helper function to resolve relative image paths and replace them with blob URLs.
    async _processHtmlForPreview(htmlContent, htmlFilePath) {
        if (!htmlContent || !htmlFilePath || !this.stateManager) return htmlContent;
        
        const zip = this.stateManager.getState().book.zip;
        if (!zip) return htmlContent;

        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlContent, 'text/html');

        const resolvePath = (base, relative) => {
            const stack = base.split('/');
            stack.pop();
            const parts = relative.split('/');
            for (const part of parts) {
                if (part === '.') continue;
                if (part === '..') {
                    if (stack.length > 0) stack.pop();
                } else {
                    stack.push(part);
                }
            }
            return stack.join('/');
        };

        const images = Array.from(doc.querySelectorAll('img[src]'));
        for (const img of images) {
            const originalSrc = img.getAttribute('src');
            if (!originalSrc || originalSrc.startsWith('data:') || originalSrc.startsWith('http')) continue;

            const imagePath = resolvePath(htmlFilePath, originalSrc);
            const imageFile = zip.file(imagePath);
            
            if (imageFile) {
                try {
                    const blob = await imageFile.async('blob');
                    img.src = URL.createObjectURL(blob);
                } catch(e) {
                    console.error(`Failed to load image blob for preview: ${imagePath}`, e);
                }
            } else {
                console.warn(`Preview image not found in zip: ${imagePath}`);
            }
        }
        return new XMLSerializer().serializeToString(doc);
    }

    async updatePreview(htmlContent, htmlFilePath) {
        if (!this.stateManager) {
            this.previewFrame.srcdoc = htmlContent;
            return;
        }

        const state = this.stateManager.getState();
        const book = state.book;

        let styleTags = '';
        if (book.files.css) {
            const cssFilePaths = book.files.css.map(f => f.path);
            const cssContents = await Promise.all(
                cssFilePaths.map(path => this.getFileContent(path).catch(e => {
                    console.warn(`Could not load CSS file ${path}:`, e);
                    return '';
                }))
            );
            styleTags = cssContents.filter(c => c).map(content => `<style>${content}</style>`).join('\n');
        }
        
        // FIX: Process HTML to resolve image paths before displaying in iframe.
        const processedHtml = await this._processHtmlForPreview(htmlContent, htmlFilePath);

        this.previewFrame.srcdoc = `
            <!DOCTYPE html>
            <html>
                <head>
                    <meta charset="UTF-8">
                    ${styleTags}
                </head>
                <body>${processedHtml}</body>
            </html>
        `;
    }

    _populateList(listElement, files) {
        listElement.innerHTML = '';
        if (!files || files.length === 0) {
            listElement.innerHTML = `<li class="px-3 py-2 text-neutral-500 text-sm">No files found.</li>`;
            return;
        }
        const fragment = document.createDocumentFragment();
        files.forEach(file => {
            const li = document.createElement('li');
            li.className = 'flex items-center p-2 rounded-md hover:bg-neutral-700/50 cursor-pointer text-sm';
            li.dataset.path = file.path;
            
            const icon = this._getIconForFile(file.mediaType);

            li.innerHTML = `
                <i data-lucide="${icon}" class="w-4 h-4 mr-2 flex-shrink-0 text-neutral-400"></i>
                <span class="truncate">${file.name}</span>
            `;
            fragment.appendChild(li);
        });
        listElement.appendChild(fragment);
        lucide.createIcons();
    }
    
    async _populateImageList(listElement, files, zip) {
        listElement.innerHTML = '';
        if (!files || files.length === 0) {
            listElement.innerHTML = `<li class="px-3 py-2 text-neutral-500 text-sm">No images found.</li>`;
            return;
        }
        const fragment = document.createDocumentFragment();
        if (!zip) return;
        for (const file of files) {
            const li = document.createElement('li');
            li.className = 'flex items-center p-2 rounded-md hover:bg-neutral-700/50 cursor-pointer';
            li.dataset.path = file.path;
            
            let imageUrl = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
            const imageFile = zip.file(file.path);
            if (imageFile) {
                const blob = await imageFile.async('blob');
                imageUrl = URL.createObjectURL(blob);
            }

            li.innerHTML = `
                <img src="${imageUrl}" alt="${file.name}" class="w-10 h-10 object-cover rounded-sm mr-3 flex-shrink-0">
                <div class="flex-grow truncate">
                    <p class="font-medium truncate text-sm">${file.name}</p>
                    <p class="text-xs text-neutral-400 truncate">${file.path}</p>
                </div>
            `;
            fragment.appendChild(li);
        }
        listElement.appendChild(fragment);
    }

    _populateMetadataForm(formElement, metadata) {
        if (!metadata) {
            formElement.innerHTML = `<p class="p-2 text-sm text-neutral-500">No metadata found.</p>`;
            return;
        }
        const fields = [
            { label: 'Title', key: 'title' }, { label: 'Author', key: 'creator' },
            { label: 'Language', key: 'language' }, { label: 'Publisher', key: 'publisher' },
            { label: 'Identifier', key: 'identifier' }, { label: 'Date', key: 'date' },
        ];
        
        let formHtml = fields.map(field => `
            <div class="mb-4">
                <label class="block text-sm font-medium text-neutral-400 mb-1">${field.label}</label>
                <input type="text" value="${metadata[field.key] || ''}" class="w-full p-2 rounded-md bg-neutral-800 border border-neutral-700" readonly>
            </div>
        `).join('');

        if (metadata.description) {
            formHtml += `
                <div class="mb-4">
                    <label class="block text-sm font-medium text-neutral-400 mb-1">Description</label>
                    <textarea class="w-full p-2 rounded-md bg-neutral-800 border border-neutral-700 h-24" readonly>${metadata.description}</textarea>
                </div>
            `;
        }
        
        formElement.innerHTML = formHtml;
    }
    
    _getIconForFile(mediaType) {
        if (mediaType === 'application/xhtml+xml') return 'file-code-2';
        if (mediaType === 'text/css') return 'paintbrush';
        if (mediaType?.startsWith('image/')) return 'image';
        return 'file-text';
    }

    showToast(message, type = 'info', duration = 5000) {
        const toast = document.createElement('div');
        const colors = { info: 'bg-blue-600', success: 'bg-green-600', error: 'bg-red-600' };
        const icons = { info: 'info', success: 'check-circle', error: 'alert-triangle' };

        toast.className = `flex items-center gap-3 px-4 py-3 rounded-lg shadow-lg text-white ${colors[type] || colors['info']} animate-fade-in-up`;
        toast.innerHTML = `<i data-lucide="${icons[type] || icons['info']}" class="w-5 h-5"></i><span>${message}</span>`;
        this.toastContainer.appendChild(toast);
        lucide.createIcons();

        setTimeout(() => toast.remove(), duration);
    }
    
    showError(message) {
        this.showToast(message, 'error', 8000);
    }
}
