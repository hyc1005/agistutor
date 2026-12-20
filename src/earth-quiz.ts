import { pickText, type Locale } from './i18n';
import type { QuizQuestion } from './ui/ExercismQuiz';

export function earthQuiz(locale: Locale, setChapterIdx: (index: number) => void): readonly QuizQuestion[] {
  return [
    {
      id: 'q-outer',
      chapterTag: pickText(locale, '01 · 地球外部圈层', '01 · Outer Spheres'),
      onReviewChapter: () => setChapterIdx(0),
      prompt: pickText(
        locale,
        '1. 海水蒸发和全球水汽输送主要靠什么提供能量？',
        '1. In Chapter 01’s hydrologic cycle, what primary energy source lifts ocean moisture aloft to drive global transport?',
      ),
      choices: [
        {
          id: 'solar',
          label: pickText(
            locale,
            '太阳辐射',
            'Solar radiation (drives evaporation & atmospheric transport), with gravity completing rainfall and runoff',
          ),
        },
        {
          id: 'core',
          label: pickText(
            locale,
            '地球内部的热量',
            'Radioactive decay heat from Earth’s inner core directly boiling ocean water',
          ),
        },
        {
          id: 'tide',
          label: pickText(
            locale,
            '月球引力引起的潮汐',
            'Lunar tidal gravity pushing seawater up onto mountain peaks',
          ),
        },
      ],
      answer: 'solar',
      explain: pickText(
        locale,
        '阳光使海水蒸发，也为大气环流提供能量。重力让降水落地，让水流向低处。',
        'Solar energy powers evaporation and atmospheric advection, while gravity returns condensed water via precipitation, rivers, and groundwater.',
      ),
    },
    {
      id: 'q-interior',
      chapterTag: pickText(locale, '02 · 地球内部圈层', '02 · Earth’s Interior'),
      onReviewChapter: () => setChapterIdx(1),
      prompt: pickText(
        locale,
        '2. 哪项观测支持外核是液态的？',
        '2. From Chapter 02’s seismic cutaway, how do geophysicists know the outer core below 2,900 km is liquid?',
      ),
      choices: [
        {
          id: 'drill',
          label: pickText(locale, '深海钻探取得了外核的液态铁样本', 'Deep ocean drilling has already pierced the mantle to sample molten iron'),
        },
        {
          id: 'swave',
          label: pickText(
            locale,
            '地震横波在约 2,900 km 深处消失',
            'Shear S-waves, which only propagate through solids, terminate abruptly at 2,900 km',
          ),
        },
        {
          id: 'temp',
          label: pickText(locale, '火山喷出的岩浆都来自外核', 'All volcanic lava at the surface originates directly from the outer core'),
        },
      ],
      answer: 'swave',
      explain: pickText(
        locale,
        '横波不能穿过液体。它在古登堡面消失，纵波也在这里突然减速。',
        'Human drilling reaches only ~12.2 km. Because liquids lack shear strength, S-waves vanish at the Gutenberg discontinuity while P-waves slow sharply.',
      ),
    },
    {
      id: 'q-rock',
      chapterTag: pickText(locale, '03 · 岩浆与三大岩转化', '03 · Rock Cycle'),
      onReviewChapter: () => setChapterIdx(2),
      prompt: pickText(
        locale,
        '3. 变质岩和岩浆岩的形成过程有什么区别？',
        '3. In Chapter 03’s rock cycle, what distinguishes metamorphism (limestone → marble) from forming igneous rock?',
      ),
      choices: [
        {
          id: 'solid',
          label: pickText(
            locale,
            '变质岩由固态岩石变化而成，岩浆岩由岩浆冷却而成',
            'Metamorphism recrystallizes rock in the solid state without melting; complete melting and cooling yields igneous rock',
          ),
        },
        {
          id: 'cool',
          label: pickText(locale, '变质岩由海水冷却形成', 'Metamorphic rocks form by rapid quenching directly in surface seawater'),
        },
        {
          id: 'same',
          label: pickText(locale, '两者都只需加热岩石就能形成', 'There is no difference — any heated rock is classified as metamorphic'),
        },
      ],
      answer: 'solid',
      explain: pickText(
        locale,
        '石灰岩在固态下重结晶，可以变成大理岩。岩浆冷却结晶后形成岩浆岩。',
        'Crossing the solidus is the key boundary: solid-state recrystallization creates metamorphic rock, whereas melting and crystallizing returns to igneous rock.',
      ),
    },
    {
      id: 'q-plates',
      chapterTag: pickText(locale, '04 · 板块俯冲与动力', '04 · Plate Subduction'),
      onReviewChapter: () => setChapterIdx(3),
      prompt: pickText(
        locale,
        '4. 海沟、火山弧和倾斜的地震带常在哪里一起出现？',
        '4. In plate tectonics, which plate boundary generates deep ocean trenches, volcanic arcs, and Wadati–Benioff seismicity?',
      ),
      choices: [
        {
          id: 'ridge',
          label: pickText(locale, '大洋中脊', 'Divergent mid-ocean ridges such as the Mid-Atlantic Ridge'),
        },
        {
          id: 'subduction',
          label: pickText(
            locale,
            '板块汇聚的俯冲带',
            'Convergent subduction zones where dense oceanic slabs sink into the mantle',
          ),
        },
        {
          id: 'interior',
          label: pickText(locale, '稳定的大陆内部', 'Stable continental cratons far from plate margins'),
        },
      ],
      answer: 'subduction',
      explain: pickText(
        locale,
        '大洋板块向下弯曲，形成海沟。地震沿俯冲板片分布。板片释放的水促进上方地幔熔融，岩浆上升形成火山弧。',
        'Divergent ridges form rift valleys and shallow quakes; convergent subduction bends oceanic slabs into trenches and triggers flux melting beneath volcanic arcs.',
      ),
    },
    {
      id: 'q-time',
      chapterTag: pickText(locale, '05 · 地质年代', '05 · Geologic Time'),
      onReviewChapter: () => setChapterIdx(4),
      prompt: pickText(
        locale,
        '5. 岩脉切穿倾斜的沉积岩。侵蚀面截断了两者，上面覆盖水平砂岩。哪种顺序正确？',
        '5. Three tilted sedimentary beds are cut by a basalt dike, both truncated by a wavy erosion surface beneath horizontal sandstone. What is the chronological order?',
      ),
      choices: [
        {
          id: 'wrong-top',
          label: pickText(locale, '水平砂岩沉积 → 玄武岩岩脉切穿 → 下部岩层倾斜', 'Horizontal sandstone → dike intrusion → lower tilting'),
        },
        {
          id: 'correct-order',
          label: pickText(
            locale,
            '下部沉积并倾斜 → 岩脉切穿 → 抬升侵蚀成不整合面 → 水平砂岩覆盖',
            'Lower beds & tilting → dike cuts across → uplift & unconformity → horizontal sandstone',
          ),
        },
        {
          id: 'wrong-dike',
          label: pickText(locale, '岩脉最先侵入 → 下部沉积岩沉积 → 水平砂岩沉积', 'Dike intrudes first → lower beds → horizontal sandstone'),
        },
      ],
      answer: 'correct-order',
      explain: pickText(
        locale,
        '岩脉切穿了倾斜岩层，所以岩脉形成得更晚。侵蚀面又截断了岩脉。最后沉积的是上方的水平砂岩。',
        'Superposition places older beds below; cross-cutting shows the dike is younger than tilted beds; the unconformity postdates the dike and predates the horizontal cover.',
      ),
    },
  ];
}
