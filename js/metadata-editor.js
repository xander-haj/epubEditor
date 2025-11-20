export default class MetadataEditor {
    constructor(container, stateManager) {
        this.container = container;
        this.stateManager = stateManager;
        this.boundHandleChange = this.handleChange.bind(this);
    }

    renderEditor() {
        const { metadata } = this.stateManager.getState().book;
        const fields = [
            { label: 'Title', key: 'title', type: 'text' },
            { label: 'Author(s)', key: 'creator', type: 'text', placeholder: 'Separate multiple with commas' },
            { label: 'Language', key: 'language', type: 'text' },
            { label: 'Publisher', key: 'publisher', type: 'text' },
            { label: 'Identifier', key: 'identifier', type: 'text', placeholder: 'e.g., ISBN' },
            { label: 'Publication Date', key: 'date', type: 'text' },
        ];

        let formHtml = '<div class="p-4 space-y-6 overflow-y-auto h-full">';

        fields.forEach(field => {
            const value = metadata[field.key] || '';
            formHtml += `
                <div>
                    <label for="meta-${field.key}" class="block text-sm font-medium text-neutral-300 mb-1">${field.label}</label>
                    <input type="${field.type}" id="meta-${field.key}" name="${field.key}" value="${value}" placeholder="${field.placeholder || ''}"
                           class="w-full p-2 rounded-md bg-neutral-800 border border-neutral-700 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition">
                </div>
            `;
        });

        const description = metadata.description || '';
        formHtml += `
            <div>
                <label for="meta-description" class="block text-sm font-medium text-neutral-300 mb-1">Description</label>
                <textarea id="meta-description" name="description" rows="5"
                          class="w-full p-2 rounded-md bg-neutral-800 border border-neutral-700 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition">${description}</textarea>
            </div>
        `;

        formHtml += '</div>';
        this.container.innerHTML = formHtml;
        this.addEventListeners();
    }

    addEventListeners() {
        this.container.removeEventListener('input', this.boundHandleChange);
        this.container.addEventListener('input', this.boundHandleChange);
    }

    handleChange(e) {
        const { name, value } = e.target;
        if (name) {
            this.stateManager.updateMetadata({ [name]: value });
        }
    }
}
