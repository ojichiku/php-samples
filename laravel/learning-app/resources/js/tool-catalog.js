/** @file ツール一覧を用途と検索語で絞り込み、同じタブで条件を復元する。 */

const controls = document.querySelector('[data-catalog-controls]');

if (controls) {
    const purpose = document.querySelector('#catalog-purpose');
    const name = document.querySelector('#catalog-name');
    const count = document.querySelector('#catalog-count');
    const empty = document.querySelector('#catalog-empty');
    const reset = document.querySelector('#catalog-reset');
    const cards = [...document.querySelectorAll('.tool-grid .available')];
    const upcoming = document.querySelector('.tool-grid .upcoming');
    const storageKey = 'tool-catalog-filters';

    /** @param {string} value 検索語または検索対象。 @returns {string} 表記の違いをそろえた文字列。 */
    const normalize = value => value.normalize('NFKC').toLowerCase().trim();
    const searchTerms = cards.map(card => [
        card.querySelector('h3').textContent,
        card.dataset.menu,
        ...(card.dataset.keywords ?? '').split('|'),
    ].map(normalize));

    /** 用途と検索語に合うカードを表示して、件数と補助表示を更新する。 */
    function updateCards() {
        const query = normalize(name.value);
        const filtered = Boolean(purpose.value || query);
        let visible = 0;

        cards.forEach((card, index) => {
            const matchesPurpose = !purpose.value || card.dataset.purpose === purpose.value;
            card.hidden = !matchesPurpose || !searchTerms[index].some(term => term.includes(query));
            if (!card.hidden) visible++;
        });

        upcoming.hidden = filtered;
        reset.hidden = !filtered;
        empty.hidden = visible !== 0;
        count.textContent = filtered ? `${visible}件を表示` : `${visible}個のツールが利用できます`;
    }

    /** 条件を同じタブの次の一覧表示へ引き継ぐ。 */
    function saveFilters() {
        updateCards();
        try {
            sessionStorage.setItem(storageKey, JSON.stringify({ purpose: purpose.value, name: name.value }));
        } catch {
            // ブラウザーが保存を拒否しても、その画面内の絞り込みは使える。
        }
    }

    try {
        const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? '{}') ?? {};
        if ([...purpose.options].some(option => option.value === saved.purpose)) purpose.value = saved.purpose;
        if (typeof saved.name === 'string') name.value = saved.name;
    } catch {
        // 保存が無効、または以前の値を読めない場合は初期表示を使う。
    }

    purpose.addEventListener('change', saveFilters);
    name.addEventListener('input', saveFilters);
    reset.addEventListener('click', () => {
        purpose.value = '';
        name.value = '';
        saveFilters();
        name.focus();
    });

    controls.hidden = false;
    updateCards();
}
