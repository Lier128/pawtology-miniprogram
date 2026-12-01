export const FIXED_USER_ID = '00000000-0000-0000-0000-000000000000'

// 对外展示的线上版本号（个人中心页脚 / 关于页页脚）。
// 发版时与 src/lib/update.js 的 APP_VERSION 一起更新：APP_VERSION 控制「更新说明」弹窗，
// 这里只负责展示，避免改展示号就触发全量用户的更新提示。
export const APP_DISPLAY_VERSION = 'v1.2.0'

export const BLACKLIST = [
  '葡萄', '葡萄干', '巧克力', '黑巧克力', '可可粉', '咖啡', '浓茶',
  '酒精', '木糖醇', '木糖醇口香糖', '洋葱', '大蒜', '香葱', '韭菜',
  '夏威夷果', '牛油果', '发酵面团', '野生蘑菇'
]

// ===== v1.2 M1 免建档极速安检 =====
// 通用「虚拟宠物」：只用于查询，不写入数据库；id 用双下划线前缀，和老数据天然不冲突。
export const QUICK_PETS = [
  {
    id: '__quick_dog__',
    name: '通用狗狗',
    type: '狗',
    breed: '通用犬种',
    age: '未知',
    weight: null,
    gender: '未设置',
    diseases: [],
    personality: [],
    allergies: [],
    isQuick: true,
    emoji: '🐶'
  },
  {
    id: '__quick_cat__',
    name: '通用猫咪',
    type: '猫',
    breed: '通用猫种',
    age: '未知',
    weight: null,
    gender: '未设置',
    diseases: [],
    personality: [],
    allergies: [],
    isQuick: true,
    emoji: '🐱'
  }
]

export const isQuickPetId = (id) => id === '__quick_dog__' || id === '__quick_cat__'

export const getQuickPet = (id) => QUICK_PETS.find((p) => p.id === id) || null

// 单次最多选几项食物（防止 AI 超时，含库外自定义食物）
export const MAX_SELECTED_FOODS = 8

// ===== v1.2 M3 专属忌口 =====
// 常用过敏原快捷标签（pet-form 用），用户也可以自己输入
export const ALLERGY_TAGS = ['鸡肉', '牛肉', '乳制品', '谷物', '鱼虾']

// 本地「建档并保存本次记录」暂存 key：快速模式下建完档把这次安检结果补存进去
export const PENDING_CHECK_KEY = 'pawtology.pending_check'

export const COLLIE_KEYWORDS = ['柯利', '边牧', '澳牧', '边境牧羊犬', '澳洲牧羊犬']

export const CATEGORIES = ['肉类', '蔬菜', '水果', '调料', '谷物', '宠物主粮', '高危特殊类', '其他']

export const DISEASES = [
  { value: '肠胃敏感', emoji: '🤢', hint: '容易呕吐/软便' },
  { value: '皮肤敏感', emoji: '🧴', hint: '过敏/爱挠痒' },
  { value: '关节问题', emoji: '🦴', hint: '腿脚不大利索' },
  { value: '泌尿问题', emoji: '💧', hint: '结石/尿频等' },
  { value: '心脏问题', emoji: '❤️', hint: '心脏病史' },
  { value: '肾脏问题', emoji: '🫘', hint: '肾指标异常' },
  { value: '牙齿口腔', emoji: '🦷', hint: '牙结石/口炎' },
  { value: '耳朵问题', emoji: '👂', hint: '耳炎/耳螨' },
  { value: '眼睛问题', emoji: '👀', hint: '泪痕/眼疾' },
  { value: '糖尿病', emoji: '🍬', hint: '血糖偏高' },
  { value: '癫痫', emoji: '⚡', hint: '有抽搐史' },
  { value: '免疫问题', emoji: '🛡️', hint: '免疫力差' }
]

export const PERSONALITY = [
  { value: '亲人粘人', emoji: '💕' },
  { value: '活泼好动', emoji: '⚡' },
  { value: '温和友善', emoji: '🤝' },
  { value: '独立高冷', emoji: '🧊' },
  { value: '胆小谨慎', emoji: '😨' },
  { value: '贪吃', emoji: '🍖' },
  { value: '挑食', emoji: '🥢' },
  { value: '护食', emoji: '🦴' },
  { value: '爱叫', emoji: '📢' },
  { value: '慵懒', emoji: '😴' },
  { value: '聪明机灵', emoji: '🧠' },
  { value: '分离焦虑', emoji: '😢' },
  { value: '见人就嗨', emoji: '🎉' }
]

export const HEALTHY_KEY = '健康没毛病'
export const MAX_TRAIT_SELECT = 6
