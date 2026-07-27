class BookmarkManager {
    constructor() {
        this.bookmarks = this.loadBookmarks();
        this.currentEditId = null;
        this.currentCategory = 'home';
        this.initializeElements();
        this.attachEventListeners();
        this.renderBookmarks();
        this.updateStats();
        this.updateCategoryCounts();
    }

    initializeElements() {
        this.modal = document.getElementById('bookmarkModal');
        this.addBookmarkBtn = document.getElementById('addBookmarkBtn');
        this.closeModalBtn = document.getElementById('closeModal');
        this.cancelBtn = document.getElementById('cancelBtn');
        this.bookmarkForm = document.getElementById('bookmarkForm');
        this.searchInput = document.getElementById('searchInput');
        this.sortBy = document.getElementById('sortBy');
        this.bookmarksContainer = document.getElementById('bookmarksContainer');
        this.modalTitle = document.getElementById('modalTitle');
        this.fetchBtn = document.getElementById('fetchMetadata');
        this.loadingIndicator = document.getElementById('loadingIndicator');
        this.pageTitle = document.getElementById('pageTitle');
        this.pageSubtitle = document.getElementById('pageSubtitle');
        this.sidebarToggle = document.getElementById('sidebarToggle');
    }

    attachEventListeners() {
        this.addBookmarkBtn.addEventListener('click', () => this.openModal());
        this.closeModalBtn.addEventListener('click', () => this.closeModal());
        this.cancelBtn.addEventListener('click', () => this.closeModal());
        this.bookmarkForm.addEventListener('submit', (e) => this.handleSubmit(e));
        this.searchInput.addEventListener('input', () => this.renderBookmarks());
        this.sortBy.addEventListener('change', () => this.renderBookmarks());
        this.fetchBtn.addEventListener('click', () => this.fetchMetadata());
        
        // Sidebar navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                const category = item.dataset.category;
                this.switchCategory(category);
            });
        });

        // Sidebar toggle for mobile
        this.sidebarToggle.addEventListener('click', () => {
            document.querySelector('.sidebar').classList.toggle('active');
        });
        
        this.modal.addEventListener('click', (e) => {
            if (e.target === this.modal) {
                this.closeModal();
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.modal.classList.contains('active')) {
                this.closeModal();
            }
        });
    }

    switchCategory(category) {
        this.currentCategory = category;
        
        // Update active state
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
        });
        document.querySelector(`[data-category="${category}"]`).classList.add('active');

        // Update page title
        if (category === 'home') {
            this.pageTitle.textContent = 'Home';
            this.pageSubtitle.textContent = 'All your bookmarks in one place';
        } else {
            this.pageTitle.textContent = category;
            const count = this.bookmarks.filter(b => b.category === category).length;
            this.pageSubtitle.textContent = `${count} bookmark${count !== 1 ? 's' : ''} in this category`;
        }

        // Close sidebar on mobile after selection
        if (window.innerWidth <= 768) {
            document.querySelector('.sidebar').classList.remove('active');
        }

        this.renderBookmarks();
    }

    loadBookmarks() {
        const stored = localStorage.getItem('bookmarks');
        return stored ? JSON.parse(stored) : [];
    }

    saveBookmarks() {
        localStorage.setItem('bookmarks', JSON.stringify(this.bookmarks));
    }

    async fetchMetadata() {
        const urlInput = document.getElementById('bookmarkUrl');
        const url = urlInput.value.trim();

        if (!url) {
            this.showNotification('⚠ Please enter a URL first!', 'warning');
            return;
        }

        if (!this.isValidUrl(url)) {
            this.showNotification('⚠ Please enter a valid URL (must start with http:// or https://)', 'warning');
            return;
        }

        this.loadingIndicator.style.display = 'flex';
        this.fetchBtn.disabled = true;

        try {
            const corsProxy = 'https://api.allorigins.win/get?url=';
            const response = await fetch(corsProxy + encodeURIComponent(url));
            const data = await response.json();
            const html = data.contents;

            const parser = new DOMParser();
            const doc = parser.parseFromString(html, 'text/html');

            const metadata = this.extractMetadata(doc, url);

            if (metadata.title && !document.getElementById('bookmarkTitle').value) {
                document.getElementById('bookmarkTitle').value = metadata.title;
            }

            if (metadata.description && !document.getElementById('bookmarkNotes').value) {
                document.getElementById('bookmarkNotes').value = metadata.description;
            }

            if (metadata.image) {
                document.getElementById('bookmarkUrl').dataset.imageUrl = metadata.image;
            }

            const category = this.smartCategorize(url, metadata);
            if (category && !document.getElementById('bookmarkCategory').value) {
                document.getElementById('bookmarkCategory').value = category;
            }

            const tags = this.autoGenerateTags(url, metadata);
            if (tags.length > 0 && !document.getElementById('bookmarkTags').value) {
                document.getElementById('bookmarkTags').value = tags.join(', ');
            }

            this.showNotification('✓ Metadata fetched successfully!', 'success');
        } catch (error) {
            console.error('Error fetching metadata:', error);
            
            const fallbackMetadata = this.extractFromUrl(url);
            
            if (fallbackMetadata.title && !document.getElementById('bookmarkTitle').value) {
                document.getElementById('bookmarkTitle').value = fallbackMetadata.title;
            }
            
            if (fallbackMetadata.category && !document.getElementById('bookmarkCategory').value) {
                document.getElementById('bookmarkCategory').value = fallbackMetadata.category;
            }

            this.showNotification('⚠ Using URL-based metadata', 'warning');
        } finally {
            this.loadingIndicator.style.display = 'none';
            this.fetchBtn.disabled = false;
        }
    }

    extractMetadata(doc, url) {
        const metadata = { title: '', description: '', image: '' };

        const ogTitle = doc.querySelector('meta[property="og:title"]');
        const ogDescription = doc.querySelector('meta[property="og:description"]');
        const ogImage = doc.querySelector('meta[property="og:image"]');

        const twitterTitle = doc.querySelector('meta[name="twitter:title"]');
        const twitterDescription = doc.querySelector('meta[name="twitter:description"]');
        const twitterImage = doc.querySelector('meta[name="twitter:image"]');

        const metaDescription = doc.querySelector('meta[name="description"]');

        metadata.title = ogTitle?.content || 
                        twitterTitle?.content || 
                        doc.querySelector('title')?.textContent || 
                        '';

        metadata.description = ogDescription?.content || 
                              twitterDescription?.content || 
                              metaDescription?.content || 
                              '';

        let imageUrl = ogImage?.content || twitterImage?.content || '';
        if (imageUrl && !imageUrl.startsWith('http')) {
            const urlObj = new URL(url);
            imageUrl = new URL(imageUrl, urlObj.origin).href;
        }
        metadata.image = imageUrl;

        metadata.title = metadata.title.trim().replace(/\s+/g, ' ');
        metadata.description = metadata.description.trim().replace(/\s+/g, ' ');

        return metadata;
    }

    extractFromUrl(url) {
        try {
            const urlObj = new URL(url);
            const domain = urlObj.hostname.replace('www.', '');
            
            let title = domain.split('.')[0];
            title = title.charAt(0).toUpperCase() + title.slice(1);

            const category = this.smartCategorize(url, { title, description: '' });

            return { title, category };
        } catch (error) {
            return { title: 'Bookmark', category: 'Other' };
        }
    }

    smartCategorize(url, metadata) {
        const urlLower = url.toLowerCase();
        const titleLower = (metadata.title || '').toLowerCase();
        const descLower = (metadata.description || '').toLowerCase();
        const combined = urlLower + ' ' + titleLower + ' ' + descLower;

        // Anime
        if (/anime|crunchyroll|funimation|animelab|myanimelist|anilist|9anime|gogoanime/.test(combined)) {
            return 'Anime';
        }

        // Movies
        if (/movie|film|cinema|imdb|rottentomatoes|netflix|hulu|primevideo|disney/.test(combined)) {
            return 'Movies';
        }

        // Coding
        if (/code|programming|developer|javascript|python|java|php|ruby|typescript|react|vue|angular/.test(combined)) {
            return 'Coding';
        }

        // Games
        if (/game|gaming|steam|playstation|xbox|nintendo|epic games|twitch/.test(combined)) {
            return 'Games';
        }

        // AI
        if (/artificial intelligence|machine learning|openai|chatgpt|midjourney|stable diffusion|huggingface|claude|bard/.test(combined)) {
            return 'AI';
        }

        // Manga
        if (/manga|manhwa|manhua|mangadex|mangaplus|viz|webtoon/.test(combined)) {
            return 'Manga';
        }

        // Music
        if (/music|spotify|soundcloud|apple music|youtube music|bandcamp|deezer/.test(combined)) {
            return 'Music';
        }

        // Wallpapers
        if (/wallpaper|background|unsplash|pexels|wallhaven|pixabay/.test(combined)) {
            return 'Wallpapers';
        }

        // Live TV
        if (/tv|television|live stream|broadcast|news channel/.test(combined)) {
            return 'Live TV';
        }

        // GitHub
        if (/github\.com|github/.test(urlLower)) {
            return 'GitHub';
        }

        // Learning Platforms
        if (/udemy|coursera|edx|khan academy|skillshare|pluralsight|linkedin learning|freecodecamp/.test(combined)) {
            return 'Learning Platforms';
        }

        // Programming Tools
        if (/vscode|jetbrains|sublime|atom|postman|insomnia|figma|docker|kubernetes/.test(combined)) {
            return 'Programming Tools';
        }

        // APIs
        if (/api|rest|graphql|endpoint|swagger|postman/.test(combined)) {
            return 'APIs';
        }

        // Simulators
        if (/simulator|emulator|sandbox|playground|codepen|jsfiddle|repl\.it/.test(combined)) {
            return 'Simulators';
        }

        // Linux
        if (/linux|ubuntu|debian|arch|fedora|redhat|terminal|bash/.test(combined)) {
            return 'Linux';
        }

        // Social Media
        if (/facebook|twitter|instagram|linkedin|tiktok|reddit|pinterest|snapchat/.test(urlLower)) {
            return 'Social Media';
        }

        // Shopping
        if (/shop|store|amazon|ebay|cart|buy|product|aliexpress|walmart/.test(combined)) {
            return 'Shopping';
        }

        // Design
        if (/design|dribbble|behance|adobe|canva|sketch/.test(combined)) {
            return 'Design';
        }

        // News
        if (/news|article|blog|medium|press|journalism/.test(combined)) {
            return 'News';
        }

        return 'Other';
    }

    autoGenerateTags(url, metadata) {
        const tags = [];
        const urlLower = url.toLowerCase();
        const titleLower = (metadata.title || '').toLowerCase();
        const descLower = (metadata.description || '').toLowerCase();

        const tagPatterns = [
            { pattern: /tutorial|guide|how-to/, tag: 'tutorial' },
            { pattern: /free/, tag: 'free' },
            { pattern: /tool|app|software/, tag: 'tool' },
            { pattern: /resource/, tag: 'resource' },
            { pattern: /reference/, tag: 'reference' },
            { pattern: /documentation|docs/, tag: 'docs' },
            { pattern: /video/, tag: 'video' },
            { pattern: /article|blog/, tag: 'article' },
            { pattern: /inspiration/, tag: 'inspiration' },
            { pattern: /template/, tag: 'template' }
        ];

        tagPatterns.forEach(({ pattern, tag }) => {
            if (pattern.test(urlLower + ' ' + titleLower + ' ' + descLower)) {
                tags.push(tag);
            }
        });

        return tags.slice(0, 5);
    }

    isValidUrl(string) {
        try {
            new URL(string);
            return string.startsWith('http://') || string.startsWith('https://');
        } catch (_) {
            return false;
        }
    }

    showNotification(message, type = 'success') {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        document.body.appendChild(notification);

        setTimeout(() => {
            notification.classList.add('show');
        }, 10);

        setTimeout(() => {
            notification.classList.remove('show');
            setTimeout(() => notification.remove(), 300);
        }, 3000);
    }

    openModal(bookmarkId = null) {
        this.modal.classList.add('active');
        document.body.style.overflow = 'hidden';

        if (bookmarkId) {
            this.currentEditId = bookmarkId;
            const bookmark = this.bookmarks.find(b => b.id === bookmarkId);
            if (bookmark) {
                this.modalTitle.textContent = 'Edit Bookmark';
                document.getElementById('bookmarkTitle').value = bookmark.title;
                document.getElementById('bookmarkUrl').value = bookmark.url;
                document.getElementById('bookmarkCategory').value = bookmark.category || '';
                document.getElementById('bookmarkTags').value = bookmark.tags.join(', ');
                document.getElementById('bookmarkNotes').value = bookmark.notes || '';
                document.getElementById('saveBtn').textContent = 'Update Bookmark';
                
                if (bookmark.imageUrl) {
                    document.getElementById('bookmarkUrl').dataset.imageUrl = bookmark.imageUrl;
                }
            }
        } else {
            this.currentEditId = null;
            this.modalTitle.textContent = 'Add New Bookmark';
            this.bookmarkForm.reset();
            document.getElementById('saveBtn').textContent = 'Save Bookmark';
        }
    }

    closeModal() {
        this.modal.classList.remove('active');
        document.body.style.overflow = '';
        this.bookmarkForm.reset();
        this.currentEditId = null;
    }

    handleSubmit(e) {
        e.preventDefault();

        const title = document.getElementById('bookmarkTitle').value.trim();
        const urlInput = document.getElementById('bookmarkUrl');
        const url = urlInput.value.trim();
        const category = document.getElementById('bookmarkCategory').value.trim();
        const tagsInput = document.getElementById('bookmarkTags').value.trim();
        const notes = document.getElementById('bookmarkNotes').value.trim();
        const imageUrl = urlInput.dataset.imageUrl || '';

        const tags = tagsInput ? tagsInput.split(',').map(tag => tag.trim()).filter(tag => tag) : [];

        if (this.currentEditId) {
            const index = this.bookmarks.findIndex(b => b.id === this.currentEditId);
            if (index !== -1) {
                this.bookmarks[index] = {
                    ...this.bookmarks[index],
                    title,
                    url,
                    category,
                    tags,
                    notes,
                    imageUrl,
                    updatedAt: new Date().toISOString()
                };
            }
        } else {
            const bookmark = {
                id: Date.now().toString(),
                title,
                url,
                category,
                tags,
                notes,
                imageUrl,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };
            this.bookmarks.unshift(bookmark);
        }

        this.saveBookmarks();
        this.renderBookmarks();
        this.updateStats();
        this.updateCategoryCounts();
        this.closeModal();
        this.showNotification('✓ Bookmark saved successfully!', 'success');
    }

    deleteBookmark(id) {
        if (confirm('Are you sure you want to delete this bookmark?')) {
            this.bookmarks = this.bookmarks.filter(b => b.id !== id);
            this.saveBookmarks();
            this.renderBookmarks();
            this.updateStats();
            this.updateCategoryCounts();
            this.showNotification('✓ Bookmark deleted', 'success');
        }
    }

    getFilteredAndSortedBookmarks() {
        let filtered = [...this.bookmarks];

        // Filter by category
        if (this.currentCategory !== 'home') {
            filtered = filtered.filter(bookmark => bookmark.category === this.currentCategory);
        }

        // Filter by search
        const searchTerm = this.searchInput.value.toLowerCase();
        if (searchTerm) {
            filtered = filtered.filter(bookmark => 
                bookmark.title.toLowerCase().includes(searchTerm) ||
                bookmark.url.toLowerCase().includes(searchTerm) ||
                bookmark.tags.some(tag => tag.toLowerCase().includes(searchTerm)) ||
                (bookmark.category && bookmark.category.toLowerCase().includes(searchTerm)) ||
                (bookmark.notes && bookmark.notes.toLowerCase().includes(searchTerm))
            );
        }

        // Sort
        const sortBy = this.sortBy.value;
        filtered.sort((a, b) => {
            switch (sortBy) {
                case 'newest':
                    return new Date(b.createdAt) - new Date(a.createdAt);
                case 'oldest':
                    return new Date(a.createdAt) - new Date(b.createdAt);
                case 'title':
                    return a.title.localeCompare(b.title);
                default:
                    return 0;
            }
        });

        return filtered;
    }

    renderBookmarks() {
        const filtered = this.getFilteredAndSortedBookmarks();

        if (filtered.length === 0) {
            const emptyMessage = this.currentCategory === 'home' 
                ? 'Start building your collection by adding your first bookmark!'
                : `No bookmarks in ${this.currentCategory} yet. Add some!`;
            
            this.bookmarksContainer.innerHTML = `
                <div class="empty-state">
                    <div class="empty-icon">🔍</div>
                    <h3>No bookmarks found</h3>
                    <p>${emptyMessage}</p>
                </div>
            `;
            return;
        }

        this.bookmarksContainer.innerHTML = filtered.map(bookmark => this.createBookmarkCard(bookmark)).join('');

        document.querySelectorAll('.edit-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.target.closest('.edit-btn').dataset.id;
                this.openModal(id);
            });
        });

        document.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = e.target.closest('.delete-btn').dataset.id;
                this.deleteBookmark(id);
            });
        });
    }

    createBookmarkCard(bookmark) {
        const date = new Date(bookmark.createdAt);
        const formattedDate = date.toLocaleDateString('en-US', { 
            year: 'numeric', 
            month: 'short', 
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });

        const categoryHTML = bookmark.category ? 
            `<span class="bookmark-category">${this.escapeHtml(bookmark.category)}</span>` : '';

        const tagsHTML = bookmark.tags.length > 0 ? 
            `<div class="bookmark-tags">
                ${bookmark.tags.map(tag => `<span class="tag">${this.escapeHtml(tag)}</span>`).join('')}
            </div>` : '';

        const notesHTML = bookmark.notes ? 
            `<div class="bookmark-notes">${this.escapeHtml(bookmark.notes)}</div>` : '';

        const imageHTML = bookmark.imageUrl ? 
            `<div class="bookmark-image">
                <img src="${this.escapeHtml(bookmark.imageUrl)}" alt="${this.escapeHtml(bookmark.title)}" onerror="this.parentElement.style.display='none'">
            </div>` : '';

        let faviconUrl = '';
        try {
            const urlObj = new URL(bookmark.url);
            faviconUrl = `https://www.google.com/s2/favicons?domain=${urlObj.hostname}&sz=32`;
        } catch (e) {
            faviconUrl = '';
        }

        const faviconHTML = faviconUrl ? 
            `<img src="${faviconUrl}" alt="" class="bookmark-favicon" onerror="this.style.display='none'">` : '';

        return `
            <div class="bookmark-card">
                ${imageHTML}
                <div class="bookmark-content">
                    <div class="bookmark-header">
                        <div>
                            <h3 class="bookmark-title">
                                ${faviconHTML}
                                ${this.escapeHtml(bookmark.title)}
                            </h3>
                            <a href="${this.escapeHtml(bookmark.url)}" target="_blank" rel="noopener noreferrer" class="bookmark-url">
                                ${this.escapeHtml(this.truncateUrl(bookmark.url))}
                            </a>
                        </div>
                        <div class="bookmark-actions">
                            <button class="icon-btn edit-btn" data-id="${bookmark.id}" title="Edit">✏️</button>
                            <button class="icon-btn delete-btn" data-id="${bookmark.id}" title="Delete">🗑️</button>
                        </div>
                    </div>
                    ${categoryHTML}
                    ${tagsHTML}
                    ${notesHTML}
                    <div class="bookmark-date">Added: ${formattedDate}</div>
                </div>
            </div>
        `;
    }

    truncateUrl(url) {
        if (url.length > 40) {
            return url.substring(0, 37) + '...';
        }
        return url;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    updateStats() {
        document.getElementById('totalBookmarks').textContent = this.bookmarks.length;

        const categories = new Set(this.bookmarks.filter(b => b.category).map(b => b.category));
        document.getElementById('totalCategories').textContent = categories.size;

        const oneWeekAgo = new Date();
        oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
        const thisWeekCount = this.bookmarks.filter(b => new Date(b.createdAt) > oneWeekAgo).length;
        document.getElementById('thisWeek').textContent = thisWeekCount;
    }

    updateCategoryCounts() {
        const categories = [
            'Anime', 'Movies', 'Coding', 'Games', 'AI', 'Manga', 'Music', 
            'Wallpapers', 'Live TV', 'GitHub', 'Learning Platforms', 
            'Programming Tools', 'APIs', 'Simulators', 'Linux', 
            'Social Media', 'Shopping', 'Design', 'News', 'Other'
        ];

        categories.forEach(category => {
            const count = this.bookmarks.filter(b => b.category === category).length;
            const countElement = document.querySelector(`[data-count="${category}"]`);
            if (countElement) {
                countElement.textContent = count;
            }
        });

        // Update subtitle if on a category page
        if (this.currentCategory !== 'home') {
            const count = this.bookmarks.filter(b => b.category === this.currentCategory).length;
            this.pageSubtitle.textContent = `${count} bookmark${count !== 1 ? 's' : ''} in this category`;
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new BookmarkManager();
});
