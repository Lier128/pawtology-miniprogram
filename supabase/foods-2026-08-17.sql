-- 2026-08-17 食物库扩充：加工肉类 / 宠物主粮 / 宠物零食 / 配料表避雷指南
-- 已在线上执行（REST 写入）；本文件保留记录，重复执行需先查重。

INSERT INTO foods (name, category, emoji, is_core_blacklist, pinyin, pinyin_initial) VALUES
('火腿肠', '肉类', '🌭', false, 'huotuichang', 'HTC'),
('热狗肠', '肉类', '🌭', false, 'regouchang', 'RGC'),
('午餐肉', '肉类', '🥫', false, 'wucanrou', 'WCR'),
('炸鸡', '肉类', '🍗', false, 'zhaji', 'ZJ'),
('鸡米花', '肉类', '🍗', false, 'jimihua', 'JMH'),
('宠物干粮', '宠物主粮', '🍚', false, 'chongwuganliang', 'CWGL'),
('宠物湿粮（主食罐头）', '宠物主粮', '🥫', false, 'chongwushiliang', 'CWSL'),
('宠物冻干粮', '宠物主粮', '🧊', false, 'chongwudongganliang', 'CWDGL'),
('宠物烘焙粮', '宠物主粮', '🍞', false, 'chongwuhongbeiliang', 'CWHBL'),
('宠物鲜食包', '宠物主粮', '🍱', false, 'chongwuxianshibao', 'CWXSB'),
('宠物处方粮（遵医嘱）', '宠物主粮', '💊', false, 'chongwuchufangliang', 'CWCFL'),
('宠物肉干', '其他', '🥩', false, 'chongwurougan', 'CWRG'),
('磨牙棒', '其他', '🦴', false, 'moyabang', 'MYB'),
('营养膏', '其他', '🧴', false, 'yingyanggao', 'YYG'),
('羊奶粉', '其他', '🥛', false, 'yangnaifen', 'YNF'),
('宠物无乳糖奶', '其他', '🥛', false, 'chongwuwurutangnai', 'CWWRTN'),
('配料表避雷指南', '其他', '📋', false, 'peiliaobiaobizhinan', 'PLBBZN');
