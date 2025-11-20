import UIManager from './ui-manager.js';
import EpubParser from './epub-parser.js';
import EditorManager from './editor-manager.js';
import EpubBuilder from './epub-builder.js';
import StateManager from './state-manager.js';
import CssEditor from './css-editor.js';
import ImageEditor from './image-editor.js';
import MetadataEditor from './metadata-editor.js';

document.addEventListener('DOMContentLoaded', () => {
    lucide.createIcons();
    
    const stateManager = new StateManager();
    const uiManager = new UIManager();
    const epubParser = new EpubParser();
    const editorManager = new EditorManager(stateManager, uiManager);
    const epubBuilder = new EpubBuilder();
    const editorContainer = document.getElementById('editor-container');
    const cssEditor = new CssEditor(editorContainer, stateManager, uiManager);
    const imageEditor = new ImageEditor(editorContainer, stateManager, uiManager);
    const metadataEditor = new MetadataEditor(editorContainer, stateManager);

    stateManager.setUIManager(uiManager);
    uiManager.setDependencies(editorManager, stateManager, cssEditor, imageEditor, metadataEditor, epubBuilder);

    const checkForSavedSession = () => {
        const savedState = stateManager.loadStateFromLocalStorage();
        if (savedState && (savedState.book.title || (savedState.book.metadata && savedState.book.metadata.title))) {
            const bookTitle = savedState.book.title || savedState.book.metadata.title;
            if (confirm(`An unsaved session for "${bookTitle}" was found. Do you want to restore it?`)) {
                stateManager.setPendingRestoreState(savedState);
                uiManager.showDropZoneForRestore(bookTitle);
                uiManager.showToast('Please re-drop the EPUB to restore your session.', 'info', 10000);
            } else {
                stateManager.clearStateFromLocalStorage();
            }
        }
    };
    
    checkForSavedSession();

    const dropZone = document.getElementById('drop-zone');

    const handleFileDrop = (file) => {
        if (file && file.name.endsWith('.epub')) {
            uiManager.showLoading('Parsing EPUB...');
            
            epubParser.parse(file).then(bookData => {
                stateManager.setBook(bookData);
                
                const wasPending = !!stateManager.getPendingRestoreState();
                const restoreStatus = stateManager.applyPendingState();

                if (wasPending) {
                    if(restoreStatus.restored) {
                        uiManager.showToast('Session restored successfully!', 'success');
                    } else { // mismatched
                        uiManager.showError("Dropped EPUB doesn't match the saved session. Starting fresh.");
                        stateManager.clearStateFromLocalStorage();
                    }
                } else {
                    stateManager.clearStateFromLocalStorage(); // New book, clear any old session
                    uiManager.showToast('EPUB loaded successfully.', 'success');
                }
                
                uiManager.showEditorUI();
                const state = stateManager.getState();
                uiManager.updateBookInfo(state.book);
                uiManager.updateFileLists(state.book);
                uiManager.addFileClickListeners();
                lucide.createIcons();

            }).catch(error => {
                console.error('Error parsing EPUB:', error);
                uiManager.showDropZone();
                uiManager.showError(`Error: ${error.message}`);
            });

        } else {
            uiManager.showError('Invalid file. Please drop an .epub file.');
        }
    };

    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropZone.classList.add('border-blue-500');
    });

    dropZone.addEventListener('dragleave', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropZone.classList.remove('border-blue-500');
    });

    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        e.stopPropagation();
        dropZone.classList.remove('border-blue-500');
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            handleFileDrop(files[0]);
        }
    });

    const sidebarTabs = document.getElementById('sidebar-tabs');
    sidebarTabs.addEventListener('click', (e) => {
        const target = e.target.closest('.sidebar-tab');
        if (target) {
            const tabName = target.dataset.tab;
            uiManager.setActiveSidebarTab(tabName);
        }
    });

    const editorViewTabs = document.getElementById('editor-view-tabs');
    editorViewTabs.addEventListener('click', (e) => {
        const target = e.target.closest('.view-tab');
        if (target) {
            const viewName = target.dataset.view;
            uiManager.setActiveEditorView(viewName);
        }
    });
});
