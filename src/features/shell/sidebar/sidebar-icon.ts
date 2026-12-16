// Shared size for the sidebar's icons (src/components/tiptap-icons/tabler-icons
// and sidebar-icons), which are Phosphor. Phosphor draws inside about three
// quarters of its box, so a row's glyph needs a bigger box than a Lucide one
// to read the same: 20px for a row, 16px for the small hover actions. Both
// are multiples of 4, where Phosphor's 16/256 stroke lands on whole pixels
// (1px at 16, 1.25px at 20).
//   <TbHome {...SB_ICON} />
export const SB_ICON = { size: 20 } as const;

// Smaller glyphs for the hover actions inside a row (…, +, pin).
export const SB_ICON_SM = { size: 16 } as const;
