// 「GIS 程序设计基础」引导式 Python notebook 的步骤内容与结果检查。
// 面向完全没写过代码的学习者：每一步包含情境引入、符号解释、示例逐行拆解和常见错误。

export type GuideCheck = {
  /** 给人看的检查说明 */
  label: string;
  kind: 'stdout' | 'source' | 'expr';
  /** stdout：至少出现一次的文本（按行去首尾空白后比较）；source：正则；expr：在内核命名空间中求值为真的 Python 表达式 */
  value: string;
  /** 未通过时的提示 */
  fail: string;
};

export type LessonSymbol = { token: string; name: string; meaning: string };
export type WalkLine = { code: string; note: string };

export type GuideStep = {
  id: string;
  title: string;
  goal: string;
  /** 生活化或 GIS 情境的引入 */
  scene: string;
  explain: string[];
  /** 本步出现的符号逐个解释 */
  symbols: LessonSymbol[];
  /** 示例代码逐行拆解 */
  example: { title: string; lines: WalkLine[] };
  /** 常见错误 */
  pitfalls: string[];
  task: string;
  /** v4：默认显示的一句话任务 */
  shortTask: string;
  /** v4：默认显示的一两句关键想法 */
  brief: string;
  hints: string[];
  starter: string;
  /** 运行前注入内核的准备代码（只在变量不存在时定义） */
  setup?: string;
  checks: GuideCheck[];
  success: string;
};

export const STATIONS_SETUP = [
  "if 'stations' not in globals():",
  "    stations = [",
  "        {'st_id': 'S01', 'NAME': '北门低洼口', 'WATER_CM': 42, 'ELEV_M': 12.4},",
  "        {'st_id': 'S02', 'NAME': '南湖桥涵洞', 'WATER_CM': 68, 'ELEV_M': 11.2},",
  "        {'st_id': 'S03', 'NAME': '图书馆广场', 'WATER_CM': 8, 'ELEV_M': 16.8},",
  "        {'st_id': 'S04', 'NAME': '东区操场', 'WATER_CM': 24, 'ELEV_M': 14.1},",
  "        {'st_id': 'S05', 'NAME': '西岸堤坝', 'WATER_CM': 55, 'ELEV_M': 11.8},",
  "    ]",
].join('\n');

export const GUIDE_STEPS: GuideStep[] = [
  {
    id: 'print',
    shortTask: '用一行 print 输出站名：南湖桥涵洞。',
    brief: 'print(...) 会把括号里的内容显示出来，文字要用英文引号括起来。',
    title: '输出语句 print',
    goal: '读懂并写出简单的输出语句',
    scene: '想象你在值班室记录积水情况：你说一句“南湖桥涵洞”，记录本上就写下这一行。print 就是让 Python 把内容“说出来”，显示在单元下方的输出区。',
    explain: [
      '程序（代码）就是写给计算机的一串指令。Python 会从第一行开始，一行一行往下执行。',
      'print 是 Python 自带的“输出”功能。括号里放你想显示的内容，执行到这一行时，内容就会出现在下方。',
    ],
    symbols: [
      { token: 'print', name: '输出指令', meaning: '把括号里的内容显示出来。它是 Python 预先定义好的名字，必须小写。' },
      { token: '( )', name: '圆括号', meaning: '括住要交给 print 的内容。左右括号要成对出现。' },
      { token: '" "', name: "引号（单引号 ' ' 也可以）", meaning: '括起来的内容是一段文字，编程里叫“字符串”。没有引号时，Python 会把文字当成变量名去查找。' },
      { token: '#', name: '注释符号', meaning: '# 后面到行尾的内容是写给人看的说明，Python 会直接跳过，不执行。' },
    ],
    example: {
      title: '示例：输出一个监测站名',
      lines: [
        { code: '# 输出图书馆广场', note: '注释行，只是说明，Python 不执行。' },
        { code: 'print("图书馆广场")', note: '执行这一行：在输出区显示 图书馆广场。注意输出时不会显示引号。' },
        { code: 'print(42)', note: '数字不用加引号，输出区显示 42。' },
      ],
    },
    pitfalls: [
      '用了中文标点，例如 print（“南湖桥涵洞”）。代码里的括号和引号必须是英文半角符号。',
      '忘了加引号，写成 print(南湖桥涵洞)。Python 会报 NameError，意思是“找不到叫这个名字的变量”。',
      'Print 首字母大写。Python 区分大小写，只有小写的 print 才有效。',
    ],
    task: '在右边的单元里，用一行 print 输出：南湖桥涵洞。写的过程中可以先看看有没有报错提示，写好后点“运行”或按 Shift+Enter 正式检查。',
    hints: [
      '先写 print，再写一对英文圆括号 ()。',
      '在括号里写上带英文引号的站名："南湖桥涵洞"。',
      '完整写法：print("南湖桥涵洞")',
    ],
    starter: '# 在下面写一行 print，输出站名“南湖桥涵洞”\n',
    checks: [
      { label: '代码里调用了 print()', kind: 'source', value: '\\bprint\\s*\\(', fail: '还没有用到 print()。' },
      { label: '输出中出现“南湖桥涵洞”', kind: 'stdout', value: '南湖桥涵洞', fail: '输出里还没有“南湖桥涵洞”，检查站名和引号。' },
    ],
    success: '做对了！输出了“南湖桥涵洞”。',
  },
  {
    id: 'variable',
    shortTask: '新建变量 water_m，保存 water_cm 换算成米的结果，再用 print 输出 water_m。',
    brief: '变量就是一个名字：用 = 把右边算出的值存进左边的名字。',
    title: '变量保存中间结果',
    goal: '使用变量保存中间结果',
    scene: '像给收纳盒贴标签：盒子里放 68 这个数，标签写 water_cm。以后只要说 water_cm，就能拿到盒子里的数。这个“贴了标签的盒子”就是变量。',
    explain: [
      '变量 = 一个名字 + 它保存的值。GIS 属性表里的字段名（如 WATER_CM）也是类似的作用：用名字找到对应的数据。',
      '用等号 = 把右边的值存进左边的名字，这一步叫“赋值”。注意：这里的 = 不是数学里的“相等”，而是“把右边存到左边”。',
      '变量保存的是赋值那一刻的值。之后即使别的变量变了，它也不会自动重新计算。',
      '每个值都有“类型”：68 是整数（int），0.68 是小数（float），"南湖桥涵洞" 是文本（str）。右边每一行的结果会显示存进去的值；下方的“当前所有变量”会显示每个变量的类型。',
    ],
    symbols: [
      { token: '=', name: '赋值号', meaning: '把右边算出的值，存进左边的变量名。先算右边，再存。' },
      { token: '/', name: '除号', meaning: '左边除以右边。68 / 100 的结果是 0.68，结果总是小数。' },
      { token: 'water_cm', name: '变量名', meaning: '自己起的名字。只能用字母、数字和下划线，不能以数字开头，中间不能有空格。' },
      { token: 'print(water_m)', name: '输出变量', meaning: '变量名不加引号，print 会输出变量里保存的值；加了引号就会原样输出 water_m 这几个字母。' },
    ],
    example: {
      title: '示例：把 42 cm 换算成米',
      lines: [
        { code: 'depth_cm = 42', note: '新建变量 depth_cm，把整数 42 存进去。' },
        { code: 'depth_m = depth_cm / 100', note: '先取出 depth_cm 的值 42，除以 100 得到 0.42，再存进新变量 depth_m。' },
        { code: 'print(depth_m)', note: '输出 depth_m 里保存的值，输出区显示 0.42。' },
      ],
    },
    pitfalls: [
      '把等号两边写反，例如 0.68 = water_m。变量名必须写在等号左边。',
      '使用变量前没有先赋值，会报 NameError。',
      '输出时给变量加了引号，print("water_m") 输出的是文字 water_m，而不是它的值。',
    ],
    task: '南湖桥涵洞积水 68 cm。单元里已经有 water_cm = 68。请新建变量 water_m，保存 water_cm 换算成米的结果（除以 100），再用 print 输出 water_m。一边写一边看右边每一行的结果：water_m 那一行显示的值是多少？',
    hints: [
      '换算的写法：water_m = water_cm / 100',
      '输出变量时不要加引号：print(water_m)',
      '完整写法：第二行写 water_m = water_cm / 100，第三行写 print(water_m)',
    ],
    starter: 'water_cm = 68\n# 1. 新建变量 water_m，保存 water_cm 换算成米的结果\n\n# 2. 输出 water_m\n',
    checks: [
      { label: '变量 water_m 等于 0.68', kind: 'expr', value: 'abs(water_m - 0.68) < 1e-9', fail: '变量 water_m 还不存在或不等于 0.68。' },
      { label: '输出中出现 0.68', kind: 'stdout', value: '0.68', fail: '还没有把 water_m 输出出来。' },
    ],
    success: '做对了！water_m 保存了 0.68，并被输出。',
  },
  {
    id: 'shared',
    shortTask: '在本单元输出 water_m 的值加上 " m"，也就是 0.68 m。',
    brief: '各个单元共用同一批变量，上一步存好的 water_m 这里可以直接用。',
    title: '单元之间共享变量',
    goal: '使用变量保存中间结果',
    scene: 'notebook 像一本可以分段运行的实验记录：每一段叫一个“单元”，但所有单元共用同一张“变量表”。前面单元存进去的值，后面单元可以直接拿来用。',
    explain: [
      '“内核”是 notebook 背后真正执行 Python 的程序。所有单元都交给同一个内核执行，所以变量是共享的。',
      '上一个单元已经算出 water_m = 0.68。只要那个单元运行过（或者按现在的代码能够算出它），这个单元就能直接使用 water_m。',
      'print 的括号里可以用英文逗号隔开多个内容，输出时它们之间会自动加一个空格。',
    ],
    symbols: [
      { token: ',', name: '逗号', meaning: '在 print 里分隔多个要输出的内容，例如 print(water_m, "m") 会输出 0.68 m。' },
      { token: '单元', name: '代码单元', meaning: 'notebook 里的一个代码框。可以点“新增单元”或在上一个单元按 Shift+Enter 新建。' },
      { token: '内核', name: 'Python 内核', meaning: '负责执行代码、记住变量的后台程序。“重启内核”会清空所有变量。' },
    ],
    example: {
      title: '示例：接着使用前面的变量',
      lines: [
        { code: '# 上一个单元：depth_m = 0.42', note: '上一个单元运行后，depth_m 被保存在内核里。' },
        { code: 'print("水深", depth_m, "m")', note: '这个单元直接使用 depth_m，输出：水深 0.42 m。' },
      ],
    },
    pitfalls: [
      '先点了“重启内核”，之前的变量会被清空，这时要回到上一步重新运行。',
      '在上一步把 water_m 改成了别的名字，这个单元就找不到 water_m。',
    ],
    task: '在本单元输出一行：water_m 的值加上“ m”，也就是 0.68 m。可以写 print(water_m, "m")。先看看下方“当前所有变量”里是否已经有 water_m。',
    hints: [
      'print 里用逗号隔开 water_m 和 "m"。',
      '如果“当前所有变量”里没有 water_m，先回到上一步，确认 water_m 已经算出来。',
      '完整写法：print(water_m, "m")',
    ],
    starter: '# 直接使用上一个单元里的 water_m\n',
    checks: [
      { label: '输出中出现“0.68 m”', kind: 'stdout', value: '0.68 m', fail: '输出里还没有“0.68 m”。' },
    ],
    success: '做对了！这里直接用了上一步保存的 water_m。',
  },
  {
    id: 'if',
    shortTask: '用 if / else 判断：water_cm 大于等于 30 时输出“预警”，否则输出“正常”。',
    brief: 'if 后面的条件成立（True）就执行缩进的代码，不成立（False）就执行 else 下面的代码。',
    title: 'if 条件判断',
    goal: '用条件或循环完成一个小任务',
    scene: '防汛值班的规则：积水达到 30 cm 就发预警，否则正常。程序也能做这种“如果……就……，否则……”的判断，这就是 if 语句。',
    explain: [
      '条件是一个会得出“成立”或“不成立”的比较，例如 water_cm >= 30。结果只有两种：True（真，成立）或 False（假，不成立）。',
      'if 后面写条件，条件成立时执行 if 下面缩进的代码；不成立时，如果写了 else，就执行 else 下面缩进的代码。两条路只会走其中一条。',
      'GIS 里的属性查询（如 WATER_CM >= 30）和 if 判断是同一件事：满足条件的留下，不满足的跳过。',
    ],
    symbols: [
      { token: 'if', name: '如果', meaning: '开始一个条件判断，后面跟条件和英文冒号。' },
      { token: ':', name: '冒号', meaning: '表示“接下来是属于这个判断的代码块”。if、else、for 那一行的末尾都要有冒号。' },
      { token: '缩进', name: '行首空格', meaning: '行首空出的 4 个空格。Python 靠缩进判断哪些行属于 if 或 for 内部。' },
      { token: '>=', name: '大于等于', meaning: '左边大于或等于右边时成立。类似的还有 >（大于）、<（小于）、<=（小于等于）、==（等于）。' },
      { token: 'else', name: '否则', meaning: '条件不成立时执行的分支。else 后面直接写冒号，不再写条件。' },
    ],
    example: {
      title: '示例：判断东区操场（24 cm）',
      lines: [
        { code: 'depth_cm = 24', note: '保存东区操场的积水深度 24。' },
        { code: 'if depth_cm >= 30:', note: '判断 24 >= 30 是否成立。结果是 False，所以跳过下一行。' },
        { code: '    print("预警")', note: '属于 if 的代码，因为缩进了 4 格。这次不会执行。' },
        { code: 'else:', note: '否则：if 条件不成立时走这里。' },
        { code: '    print("正常")', note: '属于 else 的代码，输出：正常。' },
      ],
    },
    pitfalls: [
      'if 或 else 那一行末尾漏了冒号。',
      '该缩进的行没有缩进，Python 会报 IndentationError（缩进错误）。',
      '把判断相等的 == 写成了赋值的 =。',
    ],
    task: '已知 water_cm = 68。用 if / else 判断：积水大于等于 30 cm 时输出“预警”，否则输出“正常”。写完可以试着把 68 改成 8，看右边每一行的结果（例如 if 那一行的 True / False）和输出有什么变化，再改回 68 完成检查。',
    hints: [
      'if 和 else 那一行末尾都要有英文冒号，下一行缩进 4 个空格（按 Tab 键也可以）。',
      '条件写成 if water_cm >= 30:',
      '完整写法：if water_cm >= 30: 换行后缩进写 print("预警")，再写 else: 换行后缩进写 print("正常")',
    ],
    starter: 'water_cm = 68\n# 用 if / else 判断：>= 30 输出“预警”，否则输出“正常”\n',
    checks: [
      { label: '代码里使用了 if', kind: 'source', value: '(^|\\n)\\s*if\\b', fail: '请用 if 条件判断来完成，而不是直接 print。' },
      { label: '输出为“预警”', kind: 'stdout', value: '预警', fail: '输出里还没有“预警”。68 cm 已经达到 30 cm 的阈值。' },
    ],
    success: '做对了！68 cm ≥ 30 cm，所以输出“预警”。',
  },
  {
    id: 'for',
    shortTask: '用 for 循环遍历 stations，输出积水大于等于 30 cm 的站点名称。',
    brief: 'for 会把每个站依次交给 s，缩进的代码每个站执行一次；if 用来只挑出达到 30 cm 的站。',
    title: 'for 循环批量筛选',
    goal: '用条件或循环完成一个小任务',
    scene: '图层里有很多监测站，一个个手写判断太慢。循环就是让 Python 把同一套规则自动套到每一个站上，就像按顺序逐个检查名单。',
    explain: [
      'stations 是一个“列表”（list），用方括号 [] 把多个站点按顺序装在一起。列表里的每个站点是一个“字典”（dict），用花括号 {} 保存“字段名: 值”。',
      'for s in stations: 的意思是：依次从 stations 里取出一个站点，暂时叫它 s，然后执行下面缩进的循环体。取完最后一个站，循环结束。',
      '字典用字段名取值：s["NAME"] 是站名，s["WATER_CM"] 是积水深度（厘米）。',
      '把 if 放进 for 的循环体里，就能对每个站点判断一次是否需要预警。',
    ],
    symbols: [
      { token: 'for', name: '对于每一个', meaning: '开始循环。' },
      { token: 's', name: '循环变量', meaning: '每一轮代表当前取出的那个站点，名字可以自己起。' },
      { token: 'in', name: '在……之中', meaning: '表示从后面的列表里逐个取值。' },
      { token: '[ ]', name: '方括号', meaning: '既可以表示列表，也可以按字段名从字典里取值，例如 s["NAME"]。' },
      { token: '{ }', name: '花括号', meaning: '表示字典，里面是 "字段名": 值 这样的成对数据。' },
    ],
    example: {
      title: '示例：输出积水超过 50 cm 的站名',
      lines: [
        { code: 'for s in stations:', note: '开始循环，第 1 轮 s 是 S01，第 2 轮是 S02，一直到 S05。' },
        { code: '    if s["WATER_CM"] > 50:', note: '循环体第 1 行：判断当前站点的积水是否超过 50 cm。' },
        { code: '        print(s["NAME"])', note: '属于 if 的代码，再多缩进 4 格。条件成立时输出当前站名。' },
      ],
    },
    pitfalls: [
      '字段名大小写写错，例如 s["name"]。这里的字段名是大写的 "NAME"、"WATER_CM"。',
      'print 没有缩进到 if 里面，结果每个站都会被输出。',
      '循环变量 s 只在循环中代表“当前站点”，循环结束后它保存的是最后一个站点。',
    ],
    task: 'stations 已经准备好（5 个积水监测站）。用 for 循环遍历 stations，对 WATER_CM >= 30 的站点输出它的 NAME。应输出 3 行。可以看右边 for 那一行和循环体各行按次列出的结果，了解每一轮循环后变量怎样变化。',
    hints: [
      '循环体要缩进；if 放在循环体里，它下面的 print 再多缩进一层。',
      '取字段：s["NAME"]、s["WATER_CM"]。',
      '完整写法：for s in stations: 下一行缩进写 if s["WATER_CM"] >= 30: 再下一行多缩进写 print(s["NAME"])',
    ],
    starter: '# stations 已包含 5 个监测站：S01 北门低洼口 42 cm、S02 南湖桥涵洞 68 cm、\n# S03 图书馆广场 8 cm、S04 东区操场 24 cm、S05 西岸堤坝 55 cm\n',
    setup: STATIONS_SETUP,
    checks: [
      { label: '代码里使用了 for 循环', kind: 'source', value: '(^|\\n)\\s*for\\b', fail: '请用 for 循环遍历 stations。' },
      { label: '输出了北门低洼口、南湖桥涵洞、西岸堤坝', kind: 'stdout', value: '@alerts3', fail: '预警站点应为 3 个：北门低洼口、南湖桥涵洞、西岸堤坝。检查阈值和比较符号。' },
    ],
    success: '做对了！输出了 3 个达到 30 cm 的站点。',
  },
  {
    id: 'count',
    shortTask: '统计 stations 中 ELEV_M 小于 13.0 的站点个数，存进 low_count 并输出。',
    brief: '先在循环前写 low_count = 0，每遇到一个低洼站就加 1，循环结束后再输出。',
    title: '综合：用变量累计数量',
    goal: '用条件或循环完成一个小任务',
    scene: '巡查时拿一个计数器，每发现一个低洼站点就按一下加 1。程序里的计数器就是一个变量：先设为 0，在循环里一次次加 1。',
    explain: [
      '计数前先写 low_count = 0，表示“目前找到 0 个”。',
      'low_count = low_count + 1 的意思是：先取出 low_count 现在的值，加 1，再存回 low_count。也可以简写成 low_count += 1。',
      '循环结束后再输出计数器，才是最终总数。如果把 print 缩进到循环里，每轮都会输出一次。',
    ],
    symbols: [
      { token: '+ 1', name: '加 1', meaning: '在原来的值上增加 1。' },
      { token: '+=', name: '累加赋值', meaning: 'x += 1 等同于 x = x + 1。' },
      { token: '<', name: '小于', meaning: '左边小于右边时条件成立，例如 s["ELEV_M"] < 13.0。' },
    ],
    example: {
      title: '示例：统计积水超过 50 cm 的站数',
      lines: [
        { code: 'deep_count = 0', note: '循环开始前，计数器从 0 开始。' },
        { code: 'for s in stations:', note: '逐个取出站点。' },
        { code: '    if s["WATER_CM"] > 50:', note: '当前站点积水超过 50 cm 时，执行下一行。' },
        { code: '        deep_count += 1', note: '计数器加 1。' },
        { code: 'print(deep_count)', note: '没有缩进，说明在循环外面。循环全部结束后才输出总数：2（S02 和 S05）。' },
      ],
    },
    pitfalls: [
      '忘了在循环前写 low_count = 0，第一次加 1 时会报 NameError。',
      '把 low_count = 0 写进了循环里，每轮都被清零。',
      'print(low_count) 缩进到了循环里，会输出多个中间结果。',
    ],
    task: '统计 stations 中 ELEV_M < 13.0 的低洼站点数量，保存到变量 low_count，循环结束后输出 low_count。写的过程中观察右边 low_count 那一行，以及下方“当前所有变量”里 low_count 的变化。',
    hints: [
      '循环前写 low_count = 0。',
      '条件：if s["ELEV_M"] < 13.0:',
      'print(low_count) 要写在循环外面（不缩进）。最终 low_count 应该是 3。',
    ],
    starter: '# 1. 循环前：low_count = 0\n\n# 2. 遍历 stations，ELEV_M < 13.0 时 low_count 加 1\n\n# 3. 循环结束后输出 low_count\n',
    setup: STATIONS_SETUP,
    checks: [
      { label: '代码里使用了 for 循环', kind: 'source', value: '(^|\\n)\\s*for\\b', fail: '请用 for 循环遍历 stations。' },
      { label: '变量 low_count 等于 3', kind: 'expr', value: 'low_count == 3', fail: 'low_count 还不存在或不等于 3。低于 13.0 m 的站是 S01（12.4）、S02（11.2）、S05（11.8）。' },
      { label: '输出中出现 3', kind: 'stdout', value: '3', fail: '还没有输出 low_count。' },
    ],
    success: '做对了！low_count 是 3。',
  },
];

export type CheckOutcome = { label: string; passed: boolean; fail: string };

export function stdoutLines(stdout: string): string[] {
  return stdout.replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
}

/** 去掉注释，避免注释里的示例文字让 source 检查误判。 */
export function stripComments(source: string): string {
  return source
    .split('\n')
    .map(line => {
      let quote: string | null = null;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (quote) {
          if (ch === '\\') i++;
          else if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '#') return line.slice(0, i);
      }
      return line;
    })
    .join('\n');
}

export function evaluateStaticChecks(step: GuideStep, source: string, stdout: string): CheckOutcome[] {
  const lines = stdoutLines(stdout);
  const code = stripComments(source);
  return step.checks
    .filter(c => c.kind !== 'expr')
    .map(c => {
      let passed = false;
      if (c.kind === 'source') passed = new RegExp(c.value).test(code);
      else if (c.value === '@alerts3') {
        const alerts = ['北门低洼口', '南湖桥涵洞', '西岸堤坝'];
        const safe = ['图书馆广场', '东区操场'];
        passed = alerts.every(n => lines.some(l => l.includes(n))) && !safe.some(n => lines.some(l => l.includes(n)));
      } else passed = lines.some(l => l.includes(c.value));
      return { label: c.label, passed, fail: c.fail };
    });
}
