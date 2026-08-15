import { useEffect, useState } from 'react'
import { View, Text } from '@tarojs/components'
import Taro from '@tarojs/taro'
import './index.scss'

const POLICY = [
  { h: '一、我们收集的信息', body: '1. 账号信息：当你使用微信登录时，我们会获取你的微信 OpenID（仅用于识别身份，不包含头像、昵称等公开资料）。\n2. 宠物档案：你主动填写的宠物姓名、品种、年龄、体重、性别、健康情况、性格等。\n3. 安检记录：你选择的食物、拍照分析的照片及 AI 分析结果。\n4. 设备信息：为保障运行安全，我们可能收集基础设备信息（如机型、系统版本）。' },
  { h: '二、我们如何使用信息', body: '1. 为你提供宠物饮食安检、拍照分析、历史记录等功能。\n2. 照片仅用于本次 AI 识别分析，分析完成后立即删除，不留存。\n3. 我们不会向第三方出售你的个人信息。' },
  { h: '三、信息存储', body: '1. 你的数据存储在中国境内（微信云开发）及我们使用的云数据库服务中。\n2. 我们会在合理期限内保留数据，你删除档案时相关记录一并删除。' },
  { h: '四、你的权利', body: '1. 你可以随时查看、修改、删除你的宠物档案与记录。\n2. 你可以通过「退出登录」清除本机登录状态。' },
  { h: '五、未成年人保护', body: '本小程序面向宠物主人，若你为未成年人，请在监护人陪同下使用。' },
  { h: '六、免责声明', body: 'AI 识别与分析结果仅供参考，不能替代兽医诊断。因使用本小程序产生的任何后果，本小程序不承担法律责任。' },
  { h: '七、联系我们', body: '如有疑问，可通过小程序内「个人中心 - 关于」页面的反馈渠道联系我们。' }
]

const TERMS = [
  { h: '一、服务内容', body: '本小程序提供宠物饮食信息查询与 AI 辅助分析服务，包括黑名单拦截、食物安检、拍照分析、历史记录等功能。' },
  { h: '二、用户承诺', body: '1. 如实填写宠物信息，不虚构、不冒用他人身份。\n2. 不利用本小程序从事任何违法违规活动。' },
  { h: '三、结果说明', body: 'AI 分析结果仅为参考，不构成兽医诊断。用户应自行判断喂食行为并承担相应责任，拿不准的食物请先查证再喂。' },
  { h: '四、禁止用途', body: '不得将本小程序及其中数据用于商业用途的批量抓取或二次分发。' },
  { h: '五、协议变更', body: '我们会适时更新本协议，并在小程序内公示。继续使用即视为同意更新后的协议。' }
]

export default function Legal () {
  const router = Taro.getCurrentInstance().router
  const type = (router && router.params && router.params.type) === 'terms' ? 'terms' : 'policy'
  const [title, setTitle] = useState('')
  const list = type === 'terms' ? TERMS : POLICY

  useEffect(() => {
    const t = type === 'terms' ? '用户协议' : '隐私政策'
    setTitle(t)
    try { Taro.setNavigationBarTitle({ title: '它食日记 · ' + t }) } catch (e) {}
  }, [type])

  return (
    <View className='legal'>
      <View className='legal-head'>
        <Text className='legal-title'>它食日记{title}</Text>
        <Text className='legal-date'>生效日期：2026年8月15日</Text>
      </View>
      {list.map((s) => (
        <View key={s.h} className='legal-sec'>
          <Text className='legal-h'>{s.h}</Text>
          <Text className='legal-body'>{s.body}</Text>
        </View>
      ))}
      <View className='legal-foot'>Pawtology · 给毛孩子的每顿饭把关</View>
    </View>
  )
}
