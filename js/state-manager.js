export default class StateManager {
    constructor() {
        this.state = {
            book: {
                metadata: {},
                manifest: {},
                spine: [],
                toc: [],
                files: {
                    html: [],
                    css: [],
                    images: [],
                    misc: [],
                },
                zip: null,
                coverUrl: null,
                opfPath: null,
                basePath: ''
            },
            ui: {
                activeFile: null,
                activeTab: 'html',
                unsavedChanges: false,
            },
            unsavedContent: {}
        };
        this.uiManager = null;
        this.autosaveInterval = null;
        this.autosaveFrequency = 5000;
        this.pendingRestoreState = null;
        console.log('StateManager initialized');
    }

    setUIManager(uiManager) {
        this.uiManager = uiManager;
    }

    setBook(bookData) {
        this.state.book = { ...this.state.book, ...bookData };
        this.state.unsavedContent = {};
        this.state.ui.unsavedChanges = false;
        console.log('StateManager: Book data set.', this.state);
    }
    
    updateFileContent(filePath, newContent) {
        this.state.unsavedContent[filePath] = newContent;
        if (!this.state.ui.unsavedChanges) {
             this.state.ui.unsavedChanges = true;
        }
        this.startAutosaveTimer();
        console.log(`StateManager: Staged unsaved content for ${filePath}.`);
    }

    getState() {
        return this.state;
    }

    setActiveFile(filePath) {
        this.state.ui.activeFile = filePath;
        console.log(`StateManager: Active file set to ${filePath}.`);
    }

    updateMetadata(updatedFields) {
        this.state.book.metadata = { ...this.state.book.metadata, ...updatedFields };
        this.state.ui.unsavedChanges = true;
        this.startAutosaveTimer();
        console.log('StateManager: Metadata updated.', this.state.book.metadata);
    }

    startAutosaveTimer() {
        if (this.autosaveInterval) return;
        this.autosaveInterval = setInterval(() => {
            if (this.state.ui.unsavedChanges) {
                this.saveStateToLocalStorage();
            } else {
                this.stopAutosaveTimer();
            }
        }, this.autosaveFrequency);
    }

    stopAutosaveTimer() {
        if (this.autosaveInterval) {
            clearInterval(this.autosaveInterval);
            this.autosaveInterval = null;
        }
    }

    saveStateToLocalStorage() {
        if (!this.state.book || !this.state.book.zip) return;
        try {
            const stateToSave = JSON.parse(JSON.stringify(this.state));
            delete stateToSave.book.zip;
            if (stateToSave.book.coverUrl && stateToSave.book.coverUrl.startsWith('blob:')) {
                delete stateToSave.book.coverUrl;
            }
            stateToSave.bookIdentifier = this.state.book.metadata.identifier;
            localStorage.setItem('epubEditorSession', JSON.stringify(stateToSave));
            this.state.ui.unsavedChanges = false;
            
            if (this.uiManager) {
                this.uiManager.showToast('Autosaved', 'info', 2000);
            }
            console.log('StateManager: Session autosaved.');
        } catch (error) {
            console.error('Error saving state to localStorage:', error);
            if (this.uiManager) {
                this.uiManager.showError('Could not autosave session.');
            }
        }
    }

    loadStateFromLocalStorage() {
        const savedStateJSON = localStorage.getItem('epubEditorSession');
        if (savedStateJSON) {
            try {
                return JSON.parse(savedStateJSON);
            } catch (e) {
                console.error('Error parsing saved state from localStorage:', e);
                this.clearStateFromLocalStorage();
                return null;
            }
        }
        return null;
    }

    clearStateFromLocalStorage() {
        localStorage.removeItem('epubEditorSession');
        console.log('StateManager: Cleared session from localStorage.');
    }

    getPendingRestoreState() {
        return this.pendingRestoreState;
    }

    setPendingRestoreState(state) {
        this.pendingRestoreState = state;
    }

    applyPendingState() {
        if (!this.pendingRestoreState) return { restored: false, mismatched: false };

        const savedIdentifier = this.pendingRestoreState.bookIdentifier;
        const currentIdentifier = this.state.book.metadata.identifier;
        
        let restored = false;
        let mismatched = false;

        if (savedIdentifier && savedIdentifier === currentIdentifier) {
            this.state.unsavedContent = this.pendingRestoreState.unsavedContent || {};
            this.state.book.metadata = { ...this.state.book.metadata, ...this.pendingRestoreState.book.metadata };
            
            const hasUnsavedChanges = Object.keys(this.state.unsavedContent).length > 0 ||
                JSON.stringify(this.pendingRestoreState.book.metadata) !== '{}';

            if (hasUnsavedChanges) {
                this.state.ui.unsavedChanges = true;
                this.startAutosaveTimer();
            }
            restored = true;
        } else {
            mismatched = true;
        }
        
        this.pendingRestoreState = null;
        return { restored, mismatched };
    }

    async renameFileAndUpdateReferences(oldPath, newPath) {
        console.log(`StateManager: Renaming ${oldPath} to ${newPath}`);

        const file = this.state.book.zip.file(oldPath);
        if (file) {
            const data = await file.async('arraybuffer');
            this.state.book.zip.remove(oldPath);
            this.state.book.zip.file(newPath, data);
        }

        if (this.state.unsavedContent[oldPath] !== undefined) {
            this.state.unsavedContent[newPath] = this.state.unsavedContent[oldPath];
            delete this.state.unsavedContent[oldPath];
        }

        const manifestItem = Object.values(this.state.book.manifest).find(item => item.href === oldPath);
        if (manifestItem) {
            manifestItem.href = newPath;
        }

        for (const category of Object.keys(this.state.book.files)) {
            const fileList = this.state.book.files[category];
            const fileIndex = fileList.findIndex(f => f.path === oldPath);
            if (fileIndex > -1) {
                fileList[fileIndex].path = newPath;
                fileList[fileIndex].name = newPath.split('/').pop();
                break;
            }
        }
        
        const fileTypesToSearch = ['html', 'css'];
        for (const type of fileTypesToSearch) {
            for (const file of this.state.book.files[type]) {
                const fileContent = this.state.unsavedContent[file.path] || await this.state.book.zip.file(file.path)?.async('string') || '';
                
                const searchRegex = new RegExp(this.escapeRegExp(oldPath), 'g');
                if (searchRegex.test(fileContent)) {
                    const newContent = fileContent.replace(searchRegex, newPath);
                    this.updateFileContent(file.path, newContent);
                }
            }
        }
        
        this.state.ui.unsavedChanges = true;
        console.log(`StateManager: Finished rename process for ${newPath}`);
    }

    escapeRegExp(string) {
        return string.replace(new RegExp('[.*+?^${}()|[\\\\]\\\\\\\\]', 'g'), '\\\\$&');
    }
}
