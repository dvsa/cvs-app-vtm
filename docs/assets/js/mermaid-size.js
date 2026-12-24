// docmd fits every Mermaid diagram into a 420px-high box, which shrinks tall flowcharts until the text is unreadable.
// Show each diagram at its natural size instead, capped at the content width. The zoom and fullscreen controls still work.
(() => {
	const resize = (svg) => {
		const viewBox = svg.getAttribute('viewBox');
		if (!viewBox || svg.dataset.naturalSize) return;
		const width = Number(viewBox.split(/\s+/)[2]);
		if (!width) return;
		svg.setAttribute('width', String(Math.ceil(width)));
		svg.dataset.naturalSize = 'true';
	};

	const scan = () => {
		for (const svg of document.querySelectorAll('.mermaid-wrapper > svg')) resize(svg);
	};

	new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
	document.addEventListener('DOMContentLoaded', scan);
})();
