/* words.js — 冒牌艺术家词库：6 个主题，每类 28 词，全局不重复 */
(function (root) {
  'use strict';

  var categories = [
    {
      id: 'animal',
      name: '动物',
      words: [
        '长颈鹿', '大象', '企鹅', '熊猫', '老虎', '兔子', '袋鼠', '章鱼', '蜗牛', '孔雀',
        '河马', '刺猬', '海豚', '猫头鹰', '鳄鱼', '松鼠', '骆驼', '螃蟹', '蝴蝶', '鲸鱼',
        '考拉', '狐狸', '犀牛', '蝙蝠', '火烈鸟', '变色龙', '树懒', '啄木鸟'
      ]
    },
    {
      id: 'food',
      name: '食物',
      words: [
        '火锅', '汉堡', '披萨', '寿司', '冰淇淋', '爆米花', '西瓜', '榴莲', '奶茶', '咖啡',
        '饺子', '烤鸭', '麻辣烫', '三明治', '甜甜圈', '薯条', '棒棒糖', '棉花糖', '泡面', '粽子',
        '月饼', '煎饼', '烤红薯', '糖葫芦', '小龙虾', '煎蛋', '沙拉', '关东煮'
      ]
    },
    {
      id: 'object',
      name: '日常物品',
      words: [
        '雨伞', '眼镜', '牙刷', '钥匙', '闹钟', '台灯', '冰箱', '洗衣机', '吹风机', '指甲刀',
        '充电器', '耳机', '钱包', '高跟鞋', '行李箱', '拖把', '镜子', '剪刀', '保温杯', '计算器',
        '遥控器', '电风扇', '订书机', '马克杯', '口罩', '雨衣', '扫把', '相框'
      ]
    },
    {
      id: 'place',
      name: '地点',
      words: [
        '长城', '埃菲尔铁塔', '金字塔', '迪士尼乐园', '海底世界', '动物园', '图书馆', '电影院', '游乐园', '机场',
        '火车站', '菜市场', '健身房', '博物馆', '咖啡馆', '加油站', '理发店', '幼儿园', '体育馆', '停车场',
        '摩天轮', '灯塔', '沙漠', '火山', '瀑布', '城堡', '地铁站', '天桥'
      ]
    },
    {
      id: 'activity',
      name: '运动娱乐',
      words: [
        '滑雪', '冲浪', '潜水', '蹦极', '瑜伽', '跳绳', '钓鱼', '露营', '烧烤', '放风筝',
        '打篮球', '踢足球', '游泳', '跳舞', '唱歌', '下象棋', '打麻将', '滑板', '攀岩', '骑马',
        '划船', '保龄球', '高尔夫', '乒乓球', '羽毛球', '魔术', '摄影', '密室逃脱'
      ]
    },
    {
      id: 'role',
      name: '职业角色',
      words: [
        '医生', '警察', '消防员', '厨师', '老师', '宇航员', '魔术师', '画家', '理发师', '快递员',
        '程序员', '摄影师', '运动员', '农民', '工程师', '服务员', '乐队指挥', '侦探', '海盗', '牛仔',
        '忍者', '骑士', '公主', '小丑', '超人', '圣诞老人', '美人鱼', '机器人'
      ]
    }
  ];

  var FA_WORDS = {
    defaultCategory: 'animal',
    categories: categories,
    categoryById: function (id) {
      for (var i = 0; i < categories.length; i++) {
        if (categories[i].id === id) return categories[i];
      }
      return null;
    },
    categoryName: function (id) {
      var c = this.categoryById(id);
      return c ? c.name : '';
    },
    allWords: function () {
      var out = [];
      for (var i = 0; i < categories.length; i++) {
        for (var j = 0; j < categories[i].words.length; j++) out.push(categories[i].words[j]);
      }
      return out;
    }
  };

  root.FA_WORDS = FA_WORDS;
  if (typeof module !== 'undefined' && module.exports) module.exports = FA_WORDS;
})(typeof window !== 'undefined' ? window : globalThis);
