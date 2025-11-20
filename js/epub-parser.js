export default class EpubParser {
    constructor() {
        this.zip = null;
        this.opfPath = '';
        this.basePath = '';
        this.xmlParser = new DOMParser();
    }

    async parse(file) {
        if (!window.JSZip) {
            throw new Error('JSZip library is not loaded.');
        }

        this.zip = await JSZip.loadAsync(file);
        
        const containerXmlPath = 'META-INF/container.xml';
        const containerFile = this.zip.file(containerXmlPath);
        if (!containerFile) {
            throw new Error('Invalid EPUB: META-INF/container.xml not found.');
        }

        const containerXml = await containerFile.async('string');
        const containerDoc = this.xmlParser.parseFromString(containerXml, 'application/xml');
        const rootfilePath = containerDoc.getElementsByTagName('rootfile')[0]?.getAttribute('full-path');
        if (!rootfilePath) {
            throw new Error('Invalid EPUB: Could not find rootfile path in container.xml.');
        }
        
        this.opfPath = rootfilePath;
        this.basePath = this.opfPath.includes('/') ? this.opfPath.substring(0, this.opfPath.lastIndexOf('/')) + '/' : '';

        const opfFile = this.zip.file(this.opfPath);
        if (!opfFile) {
            throw new Error(`Invalid EPUB: OPF file not found at ${this.opfPath}.`);
        }
        
        const opfXml = await opfFile.async('string');
        const opfDoc = this.xmlParser.parseFromString(opfXml, 'application/xml');

        const metadata = this._parseMetadata(opfDoc);
        const manifest = this._parseManifest(opfDoc);
        const { spineOrder, tocId } = this._parseSpine(opfDoc);
        const toc = await this._parseTOC(manifest, tocId);
        const { files, coverUrl } = await this._categorizeFilesAndGetCover(manifest, metadata);

        return {
            title: metadata.title || 'Untitled Book',
            metadata,
            manifest,
            spine: spineOrder,
            toc,
            files,
            zip: this.zip,
            coverUrl,
            opfPath: this.opfPath,
            basePath: this.basePath,
        };
    }

    _parseMetadata(opfDoc) {
        const metadataEl = opfDoc.getElementsByTagName('metadata')[0];
        if (!metadataEl) return {};

        const metadata = {};
        const dc = 'http://purl.org/dc/elements/1.1/';
        const textContent = (tag, ns) => metadataEl.getElementsByTagNameNS(ns, tag)[0]?.textContent || '';

        metadata.title = textContent('title', dc);
        metadata.creator = textContent('creator', dc);
        metadata.language = textContent('language', dc);
        metadata.publisher = textContent('publisher', dc);
        metadata.description = textContent('description', dc);
        metadata.date = textContent('date', dc);
        metadata.identifier = textContent('identifier', dc);
        
        const coverMeta = opfDoc.querySelector('meta[name="cover"]');
        if (coverMeta) {
            metadata.coverImageId = coverMeta.getAttribute('content');
        }

        return metadata;
    }

    _parseManifest(opfDoc) {
        const manifestEl = opfDoc.getElementsByTagName('manifest')[0];
        if (!manifestEl) throw new Error('Manifest not found in OPF file.');

        const manifest = {};
        const items = manifestEl.getElementsByTagName('item');
        
        for (const item of items) {
            const id = item.getAttribute('id');
            const href = decodeURIComponent(item.getAttribute('href'));
            const mediaType = item.getAttribute('media-type');
            const properties = item.getAttribute('properties');
            
            if (id) {
                manifest[id] = {
                    id,
                    href,
                    path: this.basePath + href,
                    mediaType,
                    properties: properties ? properties.split(' ') : [],
                };
            }
        }
        return manifest;
    }

    _parseSpine(opfDoc) {
        const spineEl = opfDoc.getElementsByTagName('spine')[0];
        if (!spineEl) throw new Error('Spine not found in OPF file.');
        
        const spineOrder = [];
        const items = spineEl.getElementsByTagName('itemref');
        
        for (const item of items) {
            const idref = item.getAttribute('idref');
            if (idref) {
                spineOrder.push(idref);
            }
        }

        const tocId = spineEl.getAttribute('toc');
        return { spineOrder, tocId };
    }

    async _parseTOC(manifest, tocId) {
        const toc = [];
        const navItem = Object.values(manifest).find(item => item.properties.includes('nav'));

        if (navItem) {
            const navPath = navItem.path;
            const navDir = navPath.includes('/') ? navPath.substring(0, navPath.lastIndexOf('/') + 1) : '';
            const navFile = this.zip.file(navPath);
            if (navFile) {
                const navHtml = await navFile.async('string');
                const navDoc = this.xmlParser.parseFromString(navHtml, 'application/xhtml+xml');
                const tocNav = Array.from(navDoc.getElementsByTagName('nav')).find(nav => nav.getAttribute('epub:type') === 'toc');
                if (tocNav) {
                    const links = tocNav.querySelectorAll('a');
                    links.forEach(link => {
                        const href = link.getAttribute('href');
                        if (href) toc.push({ label: link.textContent.trim(), href: navDir + href });
                    });
                    return toc;
                }
            }
        }

        const ncxItem = manifest[tocId];
        if (ncxItem) {
            const ncxPath = ncxItem.path;
            const ncxDir = ncxPath.includes('/') ? ncxPath.substring(0, ncxPath.lastIndexOf('/') + 1) : '';
            const ncxFile = this.zip.file(ncxPath);
            if (ncxFile) {
                const ncxXml = await ncxFile.async('string');
                const ncxDoc = this.xmlParser.parseFromString(ncxXml, 'application/xml');
                const navPoints = ncxDoc.getElementsByTagName('navPoint');
                for (const point of navPoints) {
                    const label = point.querySelector('navLabel > text')?.textContent || '';
                    const src = point.querySelector('content')?.getAttribute('src') || '';
                    if (label && src) toc.push({ label, href: ncxDir + src.split('#')[0] });
                }
                return toc;
            }
        }
        return toc;
    }

    async _categorizeFilesAndGetCover(manifest, metadata) {
        const files = { html: [], css: [], images: [], misc: [] };
        let coverUrl = null;

        const coverItemId = metadata.coverImageId;
        const coverItemById = coverItemId ? manifest[coverItemId] : null;
        const coverItemByProp = Object.values(manifest).find(item => item.properties.includes('cover-image'));
        const coverItem = coverItemById || coverItemByProp;
        
        if (coverItem) {
            const coverFile = this.zip.file(coverItem.path);
            if (coverFile) {
                const blob = await coverFile.async('blob');
                coverUrl = URL.createObjectURL(blob);
            }
        }

        for (const item of Object.values(manifest)) {
            const fileInfo = {
                id: item.id,
                name: item.path.split('/').pop(),
                path: item.path,
                mediaType: item.mediaType,
            };

            if (item.mediaType === 'application/xhtml+xml') files.html.push(fileInfo);
            else if (item.mediaType === 'text/css') files.css.push(fileInfo);
            else if (item.mediaType?.startsWith('image/')) files.images.push(fileInfo);
            else files.misc.push(fileInfo);
        }
        return { files, coverUrl };
    }
}
