// IDs 0–14 are stable keys from the original character sheet.
export const views: Record<number, [string, string]> = {
  15: [
    'Neutral master',
    'seated facing the lens directly, relaxed shoulders, calm neutral expression and closed lips',
  ],
  0: ['Front', 'neutral, facing straight into the camera'],
  1: ['Left 45°', 'neutral, turned 45 degrees toward the left side of the frame'],
  16: ['Right 45°', 'neutral, turned 45 degrees toward the right side of the frame'],
  2: ['Left profile', 'neutral, in true side profile facing left'],
  17: ['Right profile', 'neutral, in true side profile facing right'],
  18: ['From above', 'front view, camera slightly above eye level looking down, calm direct gaze'],
  19: ['From below', 'front view, camera slightly below eye level looking up, calm direct gaze'],
  12: ['Waist front', 'seated, facing the camera'],
  13: ['Waist ¾', 'seated, head and torso turned 45 degrees to the left'],
  20: ['Waist right ¾', 'seated, head and torso turned 45 degrees to the right'],
  14: ['Waist profile', 'seated in side profile facing left'],
  21: ['Waist back', 'seated with back to camera, show back of head and shoulders'],
  22: ['Neutral', 'relaxed eyes and lips gently closed'],
  23: ['Gentle smile', 'soft closed-mouth smile and warm eye contact'],
  3: ['Laughing', 'laughing naturally, facing the camera'],
  4: ['Shy smile', 'looking down with a shy smile'],
  5: ['Surprised', 'surprised, eyebrows raised, lips slightly parted'],
  24: ['Thinking', 'thinking, gaze just off camera and slightly raised brow'],
  25: ['Disappointed', 'slightly downcast eyes with subtly lowered lip corners'],
  26: ['Worried', 'worried, brows gently drawn together, lips slightly pressed'],
  27: ['Relieved', 'relieved, softened eyes and a small smile after exhaling'],
  28: ['Playful', 'playful, one eyebrow lifted and an asymmetric smile'],
  29: ['Sleepy', 'sleepy, relaxed eyelids and a soft unfocused gaze'],
  30: ['Moved', 'touched by a kind gesture, moist eyes and a faint grateful smile'],
  31: ['Sitting naturally', 'sitting upright comfortably, hands relaxed in lap'],
  32: ['Leaning in', 'leaning forward a little as if sharing a secret, looking into lens'],
  33: ['Chin on hand', 'chin lightly resting on one hand, elbow on table, lips visible'],
  34: ['Holding a cup', 'both hands around a plain ceramic cup below the chin'],
  35: ['Window gaze', 'looking to a window on the left with a reflective gaze'],
  36: ['Hiding a laugh', 'laughing behind one loosely raised hand, fingers partially covering mouth'],
  37: ['Hands on table', 'both hands relaxed on a wooden table, forearms visible'],
  6: ['Full front', 'standing facing the camera'],
  7: ['Full side', 'standing in side profile'],
  8: ['Full back', 'standing with her back to the camera'],
  9: ['Clothing', 'clothing'],
  10: ['Hairstyle', 'hairstyle'],
  38: ['Accessories', 'accessories'],
  39: ['Makeup', 'makeup'],
  11: ['Background', 'background'],
  40: ['Season', 'season and weather'],
  41: ['Lighting', 'lighting'],
};
export type Section = {
  id: number;
  title: string;
  ids: number[];
  tip: string;
  tall?: boolean;
  extra?: boolean;
  guide?: boolean;
};
export const sections: Section[] = [
  {
    id: 0,
    title: 'Identity',
    ids: [15, 0, 1, 16, 2, 17, 18, 19],
    tip: 'Start with a neutral waist-up master. Check face angles against the source portrait.',
  },
  {
    id: 3,
    title: 'Upper body',
    ids: [12, 13, 20, 14, 21],
    tip: 'Show the whole head, shoulders, elbows and waist. Keep the same clothes and seated camera height.',
    tall: true,
  },
  {
    id: 4,
    title: 'Expressions',
    ids: [22, 23, 3, 4, 5, 24, 25, 26, 27, 28, 29, 30],
    tip: 'Keep expressions subtle with consistent light and a clear view of the face.',
  },
  {
    id: 5,
    title: 'Poses',
    ids: [31, 32, 33, 34, 35, 36, 37],
    tip: 'Use hand-over-mouth poses for silent reactions. Keep lips visible for speech.',
    tall: true,
  },
  {
    id: 1,
    title: 'Full body',
    ids: [6, 7, 8],
    tip: 'Optional turnaround for standing or wide shots. Outside the core 32.',
    tall: true,
    extra: true,
  },
  {
    id: 2,
    title: 'Appearance',
    ids: [9, 10, 38, 39],
    tip: 'Upload guides for clothing, hair, accessories or makeup. Use Add node in Workflow to combine them.',
    guide: true,
    extra: true,
  },
  {
    id: 6,
    title: 'Environment',
    ids: [11, 40, 41],
    tip: 'Use a location, season or lighting photo for this episode. These guides stay out of the identity sheet.',
    guide: true,
    extra: true,
  },
];
export function sectionFor(index: number) {
  const group = sections.find((s) => s.ids.includes(index));
  if (!group) throw Error('Choose a character view.');
  return group;
}
export const core = sections.filter((s) => !s.extra).flatMap((s) => s.ids);
export const planBatch = (slots: readonly (string | null | undefined)[], all = false) =>
  core.filter((i) => all || !slots[i]);
export function requestFor(index: number) {
  const section = sectionFor(index);
  if (!section || section.guide) throw Error('Choose a character view.');
  const framing =
    index === 15 || section.tall
      ? section.id === 1
        ? 'Full length, entire head and shoes visible, arms relaxed'
        : 'Waist-up seated shot with whole head, shoulders and elbows visible'
      : 'Chest-up portrait including head, shoulders and upper chest';
  const purpose = section.id === 4 ? 'Face directly forward with a subtle expression. ' : '';
  return [
    framing + '.',
    purpose + views[index][1] + '.',
    'Same adult woman as <Picture 1>, preserve her facial proportions, hairline, hair color and natural skin texture. Keep hair clear of the face. Plain light gray opaque crew-neck shirt, dark trousers, no jewelry or elaborate makeup.',
    'Soft even studio lighting, simple warm gray background. One realistic photograph, no collage, labels or text.',
  ].join(' ');
}
export function guideFor(index: number, src: string) {
  const [label, detail] = views[index];
  const { guide, id, tall } = sectionFor(index);
  const roles: Record<number, string> = {
    0: 'head angle',
    1: 'body proportions and pose',
    3: 'torso angle and pose',
    4: 'expression',
    5: 'gesture and pose',
  };
  const role = roles[id];
  const direction = guide
    ? 'Use only the ' +
      detail +
      ' from <Picture 2>. Ignore the identity and pose of anyone in that picture.'
    : 'Use <Picture 2> for ' + role + ' only. Show her ' + detail + '.';
  return {
    index,
    label,
    src,
    field: guide && [9, 10, 11].includes(index) ? detail : 'framing',
    framing: id === 1 ? 'full' : tall ? 'waist' : '',
    direction: direction + ' Return one photograph.',
  };
}

export function referencePrompts() {
  return core.map((id) => ({
    id,
    section: sectionFor(id).title,
    view: views[id][0],
    prompt: requestFor(id),
  }));
}

export type Guide = ReturnType<typeof guideFor>;
