export default class EpubBuilder {
    constructor() {
        console.log('EpubBuilder initialized');
    }

    async buildEpub(state) {
        const zip = new JSZip();

        // Add mimetype file (no compression)
        zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

        // Add META-INF/container.xml from the original zip.
        const containerXmlPath = 'META-INF/container.xml';
        const containerFile = state.book.zip.file(containerXmlPath);
        if (containerFile) {
            const containerContent = await containerFile.async('string');
            zip.file(containerXmlPath, containerContent);
        } else {
            throw new Error('Cannot save EPUB: The original file is missing META-INF/container.xml.');
        }

        // Get the updated OPF content string
        const opfPath = state.book.opfPath;
        let opfContentStr = await state.book.zip.file(opfPath).async('string');
        const allFilesFromManifest = Object.values(state.book.manifest);
        const updatedOpfContentStr = this._updateOpfContent(opfContentStr, state, allFilesFromManifest);

        const filePromises = [];

        // Iterate over ALL files in the original zip to ensure nothing is missed.
        for (const relativePath in state.book.zip.files) {
            const file = state.book.zip.files[relativePath];
            if (file.dir) {
                continue; // Skip directories
            }

            // Skip files handled manually at the start
            if (relativePath === 'mimetype' || relativePath === containerXmlPath) {
                continue;
            }

            let contentPromise;

            if (relativePath === opfPath) {
                // Use the modified OPF content
                contentPromise = Promise.resolve(updatedOpfContentStr);

            } else if (state.unsavedContent[relativePath] !== undefined) {
                // Use the unsaved content from the editor for modified files
                const unsavedData = state.unsavedContent[relativePath];
                const manifestItem = allFilesFromManifest.find(item => item.path === relativePath);
                
                if (manifestItem && manifestItem.mediaType === 'application/xhtml+xml') {
                    contentPromise = Promise.resolve(this._createXhtmlDocument(unsavedData, state.book.title, state.book.language));
                } else {
                    contentPromise = Promise.resolve(unsavedData);
                }
            } else {
                // For all other unmodified files, copy them directly from the original zip
                contentPromise = file.async('blob');
            }

            filePromises.push(
                contentPromise.then(content => ({
                    path: relativePath,
                    content
                }))
            );
        }
        
        const allFiles = await Promise.all(filePromises);

        allFiles.forEach(file => {
            if (file && file.content) {
                zip.file(file.path, file.content);
            }
        });


        // Generate the final EPUB blob
        const blob = await zip.generateAsync({
            type: 'blob',
            mimeType: 'application/epub+zip',
            compression: 'DEFLATE'
        });

        let safeTitle = state.book.metadata.title ? state.book.metadata.title.replace(/[^a-z0-9]/gi, '_').toLowerCase() : 'book';
        if (safeTitle.length === 0 || safeTitle.startsWith('_')) {
            safeTitle = 'book';
        }

        this._triggerDownload(blob, `${safeTitle}.epub`);
    }

    _updateOpfContent(opfString, state, allFiles) {
        const parser = new DOMParser();
        const serializer = new XMLSerializer();
        const doc = parser.parseFromString(opfString, "application/xml");
        const errorNode = doc.querySelector('parsererror');
        if (errorNode) {
            console.error('Error parsing OPF XML:', errorNode.textContent);
            return opfString;
        }

        const opfNS = "http://www.idpf.org/2007/opf";
        const dcNS = "http://purl.org/dc/elements/1.1/";
        
        const metadataEl = doc.getElementsByTagNameNS(opfNS, 'metadata')[0];
        if (metadataEl) {
            const updatedMeta = state.book.metadata;
            Object.keys(updatedMeta).forEach(key => {
                if (updatedMeta[key]) {
                    let el = metadataEl.getElementsByTagNameNS(dcNS, key)[0];
                    if (!el) {
                        el = doc.createElementNS(dcNS, `dc:${key}`);
                        metadataEl.appendChild(el);
                    }
                    el.textContent = updatedMeta[key];
                }
            });
        }
        
        const manifestEl = doc.getElementsByTagNameNS(opfNS, 'manifest')[0];
        if (manifestEl) {
            const items = Array.from(manifestEl.getElementsByTagNameNS(opfNS, 'item'));
            items.forEach(item => manifestEl.removeChild(item));
            
            allFiles.forEach(file => {
                const item = doc.createElementNS(opfNS, 'item');
                item.setAttribute('id', file.id);
                item.setAttribute('href', file.href);
                item.setAttribute('media-type', file.mediaType);
                if (file.properties && file.properties.length > 0) {
                    item.setAttribute('properties', file.properties.join(' '));
                }
                manifestEl.appendChild(item);
            });
        }

        const spineEl = doc.getElementsByTagNameNS(opfNS, 'spine')[0];
        if (spineEl) {
            const itemrefs = Array.from(spineEl.getElementsByTagNameNS(opfNS, 'itemref'));
            itemrefs.forEach(itemref => spineEl.removeChild(itemref));

            state.book.spine.forEach(idref => {
                const itemref = doc.createElementNS(opfNS, 'itemref');
                itemref.setAttribute('idref', idref);
                spineEl.appendChild(itemref);
            });
        }
        
        return serializer.serializeToString(doc);
    }
    
    _createXhtmlDocument(bodyContent, title, lang = 'en') {
        const cleanTitle = title ? title.replace(/</g, '&lt;').replace(/>/g, '&gt;') : 'Content';
        const wrappedBody = bodyContent.trim().startsWith('<') ? bodyContent : `<p>${bodyContent}</p>`;
        return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}">
<head>
    <title>${cleanTitle}</title>
</head>
<body>
    ${wrappedBody}
</body>
</html>`;
    }

    _triggerDownload(blob, fileName) {
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(link.href);
    }
}

