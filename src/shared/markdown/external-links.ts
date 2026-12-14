import type { HastPluginDefinition } from 'satteri';

// The markdown bodies (project pages, About, FAQ) may carry links to other
// sites. This Sätteri hast plugin gives them the same treatment as
// ExternalLink: open in a new tab, with a safe rel and a note for screen
// readers. The outward icon is painted by CSS for every a[target="_blank"].

const isExternal = (url: unknown): url is string =>
  typeof url === 'string' && /^https?:\/\//i.test(url.trim());

export const externalLinksPlugin = {
  name: 'external-links',
  element: {
    filter: ['a'],
    visit(node, ctx) {
      const { href } = node.properties;
      if (!isExternal(href)) return;
      ctx.setProperty(node, 'target', '_blank');
      ctx.setProperty(node, 'rel', ['noopener', 'noreferrer']);
      ctx.appendChild(node, {
        type: 'element',
        tagName: 'span',
        properties: { className: ['sr-only'] },
        children: [{ type: 'text', value: ' (opens in a new tab)' }],
      });
    },
  },
} satisfies HastPluginDefinition;
