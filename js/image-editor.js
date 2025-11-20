export default class ImageEditor {
    constructor(container, stateManager, uiManager) {
        this.container = container;
        this.stateManager = stateManager;
        this.uiManager = uiManager;
    }

    async renderEditor(filePath) {
        this.container.innerHTML = `<div class="flex items-center justify-center h-full text-neutral-600"><i data-lucide="loader-2" class="w-8 h-8 animate-spin"></i></div>`;
        lucide.createIcons();

        try {
            const state = this.stateManager.getState();
            const file = state.book.files.images.find(f => f.path === filePath);
            if (!file) throw new Error('Image file not found in state.');

            const unsavedContent = state.unsavedContent[filePath];
            let imageUrl, fileBlob;

            if (unsavedContent) {
                fileBlob = (unsavedContent instanceof Blob) ? unsavedContent : new Blob([unsavedContent]);
                imageUrl = URL.createObjectURL(fileBlob);
            } else {
                const zipFile = state.book.zip.file(filePath);
                if (!zipFile) throw new Error('Image file not found in EPUB.');
                fileBlob = await zipFile.async('blob');
                imageUrl = URL.createObjectURL(fileBlob);
            }
            
            const fileSize = (fileBlob.size / 1024).toFixed(2) + ' KB';

            this.container.innerHTML = `
                <div class="p-4 h-full flex flex-col">
                    <div class="flex-grow flex items-center justify-center bg-black/20 rounded-lg overflow-hidden my-2">
                        <img src="${imageUrl}" alt="${file.name}" class="max-w-full max-h-full object-contain">
                    </div>
                    <div class="flex-shrink-0 pt-4">
                        <div class="mb-4">
                            <p class="font-semibold text-lg truncate">${file.name}</p>
                            <p class="text-sm text-neutral-400 truncate">${file.path}</p>
                            <p class="text-sm text-neutral-500">${file.mediaType} - ${fileSize}</p>
                        </div>
                        <div class="flex items-center gap-2">
                            <button id="replace-image-btn" class="btn">Replace Image</button>
                            <button id="rename-image-btn" class="btn">Rename Image</button>
                            <button id="download-image-btn" class="btn">Download Image</button>
                        </div>
                    </div>
                </div>
            `;
            
            this.addEventListeners(filePath, file.name, fileBlob);

        } catch (error) {
            console.error('Error rendering image editor:', error);
            this.container.innerHTML = `<div class="p-4 text-red-400">Error: ${error.message}</div>`;
            this.uiManager.showError('Could not load image details.');
        }
    }

    addEventListeners(filePath, fileName, fileBlob) {
        document.getElementById('replace-image-btn').addEventListener('click', () => this.handleReplace(filePath));
        document.getElementById('rename-image-btn').addEventListener('click', () => this.handleRename(filePath));
        document.getElementById('download-image-btn').addEventListener('click', () => this.handleDownload(fileName, fileBlob));
    }

    handleReplace(filePath) {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = async e => {
            const file = e.target.files[0];
            if (!file) return;

            if (!file.type.startsWith('image/')) {
                this.uiManager.showError('Invalid file type. Please select an image.');
                return;
            }

            const arrayBuffer = await file.arrayBuffer();
            this.stateManager.updateFileContent(filePath, arrayBuffer);
            this.uiManager.showToast('Image replaced. Save EPUB to apply changes.', 'success');
            await this.renderEditor(filePath);
        };
        input.click();
    }

    async handleRename(filePath) {
        const currentName = filePath.split('/').pop();
        const newName = prompt('Enter a new filename:', currentName);

        if (!newName || newName === currentName) return;

        if (new RegExp('[<>:"/\\\\|?*]').test(newName)) {
            this.uiManager.showError('Invalid filename. Contains forbidden characters.');
            return;
        }

        const pathParts = filePath.split('/');
        pathParts.pop();
        const newPath = (pathParts.length > 0 ? pathParts.join('/') + '/' : '') + newName;
        
        this.container.innerHTML = `<div class="flex items-center justify-center h-full text-neutral-600"><i data-lucide="loader-2" class="w-8 h-8 animate-spin"></i><p class="ml-4">Renaming file and updating references...</p></div>`;
        lucide.createIcons();

        try {
            await this.stateManager.renameFileAndUpdateReferences(filePath, newPath);

            this.uiManager.updateFileLists(this.stateManager.getState().book);
            this.stateManager.setActiveFile(newPath);
            this.uiManager.currentFilePath.textContent = newPath;
            await this.renderEditor(newPath);
            
            this.uiManager.showToast('File renamed successfully.', 'success');

        } catch (error) {
            console.error('Error renaming file:', error);
            this.uiManager.showError(`Rename failed: ${error.message}`);
            await this.renderEditor(filePath);
        }
    }

    handleDownload(fileName, fileBlob) {
        const url = URL.createObjectURL(fileBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }
}
