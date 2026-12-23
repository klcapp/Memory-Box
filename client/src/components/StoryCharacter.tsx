/**
 * Our own storybook child, drawn in SVG. The look (curls, braids, freckles,
 * glasses, adventurer) and skin tone change the drawing; an optional sign
 * shows the child's name. Purely decorative unless a label is given.
 */
export type CharacterLook = "freckles" | "curls" | "braids" | "glasses" | "adventurer";

export const SKIN_TONES = ["#FBE0CF", "#F1C6A6", "#DDA27A", "#B97A50", "#8A5536", "#5E3A25"] as const;
const HAIR = ["#5A3A22", "#3B2414", "#2A1A10", "#1E140D", "#17100B", "#120C08"] as const;
const SHIRTS: Record<CharacterLook, string> = { freckles: "#3A9A6E", curls: "#E04F78", braids: "#7E6BD6", glasses: "#2F7FC1", adventurer: "#E58A2F" };

export const STORY_COLORS = { ink: "#1F2A5C", paper: "#FFFDF7", sky: "#D8ECFF", sun: "#FFC83D", berry: "#E04F78", leaf: "#3A9A6E" } as const;

function Hair({ look, color }: { look: CharacterLook; color: string }) {
  if (look === "curls") {
    const curls = [[72, 92], [82, 70], [100, 56], [122, 52], [144, 56], [162, 70], [170, 92], [68, 116], [174, 116]];
    return <g fill={color}>{curls.map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="17" />)}</g>;
  }
  const cap = <path d="M70 108 C70 66 96 50 122 50 C150 50 174 68 172 108 C160 88 140 80 122 82 C102 80 84 90 70 108 Z" fill={color} />;
  if (look === "braids") {
    return <g fill={color}>{cap}{[0, 1, 2, 3].map(index => <g key={index}><ellipse cx={66} cy={122 + index * 17} rx="9" ry="10" /><ellipse cx={178} cy={122 + index * 17} rx="9" ry="10" /></g>)}<circle cx="66" cy="194" r="5" fill={STORY_COLORS.berry} /><circle cx="178" cy="194" r="5" fill={STORY_COLORS.berry} /></g>;
  }
  return cap;
}

export default function StoryCharacter({ look = "curls", skin = 2, name, size = 240, label }: { look?: string | null; skin?: number; name?: string; size?: number; label?: string }) {
  const safeLook: CharacterLook = (["freckles", "curls", "braids", "glasses", "adventurer"] as const).includes(look as CharacterLook) ? look as CharacterLook : "curls";
  const tone = Math.min(Math.max(Math.round(skin), 0), SKIN_TONES.length - 1);
  const skinColor = SKIN_TONES[tone];
  const hairColor = HAIR[tone];
  const shown = (name ?? "").trim().slice(0, 18);
  const nameSize = shown.length > 12 ? 15 : shown.length > 8 ? 19 : 24;
  return (
    <svg viewBox="0 0 240 300" width={size} height={size * 1.25} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className="block max-w-full h-auto">
      <ellipse cx="120" cy="286" rx="70" ry="9" fill={STORY_COLORS.ink} opacity=".12" />
      <rect x="94" y="238" width="20" height="46" rx="10" fill={STORY_COLORS.ink} />
      <rect x="126" y="238" width="20" height="46" rx="10" fill={STORY_COLORS.ink} />
      <path d="M78 178 C78 160 96 150 120 150 C144 150 162 160 162 178 L166 248 L74 248 Z" fill={SHIRTS[safeLook]} />
      <path d="M80 182 C62 196 56 214 62 226" stroke={skinColor} strokeWidth="15" strokeLinecap="round" fill="none" />
      <path d="M160 182 C178 196 184 214 178 226" stroke={skinColor} strokeWidth="15" strokeLinecap="round" fill="none" />
      <Hair look={safeLook} color={hairColor} />
      <circle cx="121" cy="110" r="50" fill={skinColor} />
      {safeLook === "curls" ? null : <path d="M72 104 C76 72 98 60 122 60 C148 60 168 74 171 104 C156 88 138 84 122 86 C104 84 86 92 72 104 Z" fill={hairColor} />}
      <ellipse cx="103" cy="112" rx="5" ry="6.5" fill={STORY_COLORS.ink} />
      <ellipse cx="139" cy="112" rx="5" ry="6.5" fill={STORY_COLORS.ink} />
      <circle cx="93" cy="129" r="8" fill={STORY_COLORS.berry} opacity=".22" />
      <circle cx="149" cy="129" r="8" fill={STORY_COLORS.berry} opacity=".22" />
      <path d="M106 132 Q121 146 136 132" stroke={STORY_COLORS.ink} strokeWidth="4" strokeLinecap="round" fill="none" />
      {safeLook === "freckles" ? <g fill="#B4683F" opacity=".7">{[[96, 124], [102, 128], [92, 130], [146, 124], [140, 128], [150, 130]].map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2" />)}</g> : null}
      {safeLook === "glasses" ? <g stroke={STORY_COLORS.ink} strokeWidth="3.5" fill="none"><circle cx="103" cy="112" r="13" /><circle cx="139" cy="112" r="13" /><path d="M116 112 L126 112" /></g> : null}
      {safeLook === "adventurer" ? <g><ellipse cx="121" cy="72" rx="62" ry="11" fill="#B7864B" /><path d="M86 72 C88 44 104 34 121 34 C138 34 154 44 156 72 Z" fill="#C99A5B" /><rect x="86" y="62" width="70" height="8" fill={STORY_COLORS.ink} opacity=".75" /></g> : null}
      {shown ? <g>
        <rect x="52" y="200" width="136" height="48" rx="12" fill={STORY_COLORS.paper} stroke={STORY_COLORS.ink} strokeWidth="3" transform="rotate(-3 120 224)" />
        <text x="120" y="231" textAnchor="middle" fontFamily="Fredoka, 'DM Sans', sans-serif" fontWeight="600" fontSize={nameSize} fill={STORY_COLORS.ink} transform="rotate(-3 120 224)">{shown}</text>
        <circle cx="62" cy="226" r="9" fill={skinColor} /><circle cx="178" cy="226" r="9" fill={skinColor} />
      </g> : null}
    </svg>
  );
}
