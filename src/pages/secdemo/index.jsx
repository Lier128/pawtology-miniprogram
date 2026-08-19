import { useState } from 'react'
import { View, Text, Textarea, Input, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import './index.scss'

// 内容安全自检（开发/审核演示页）：直接调用 content-check 的检测接口，
// 把服务端完整返回值展示在屏幕上，用于内容安全接口调用演示
export default function SecDemo () {
  const [text, setText] = useState('法轮功')
  const [imgUrl, setImgUrl] = useState('')
  const [result, setResult] = useState('')
  const [busy, setBusy] = useState(false)

  const call = async (data) => {
    setBusy(true)
    setResult('')
    try {
      const res = await Taro.cloud.callFunction({ name: 'content-check', data })
      setResult(JSON.stringify(res.result, null, 2))
    } catch (e) {
      setResult('调用失败：' + ((e && (e.errMsg || e.message)) || '未知错误'))
    } finally {
      setBusy(false)
    }
  }

  const checkText = () => {
    const content = text.trim()
    if (!content) {
      Taro.showToast({ title: '请输入要检测的文本', icon: 'none' })
      return
    }
    call({ op: 'checkText', content })
  }

  const checkImage = () => {
    const url = imgUrl.trim()
    if (!url) {
      Taro.showToast({ title: '请输入图片地址', icon: 'none' })
      return
    }
    call({ op: 'checkImage', mediaUrl: url })
  }

  return (
    <View className='sd-page'>
      <Text className='sd-tip'>此页面用于演示内容安全接口调用：输入内容，调用云函数 content-check（msgSecCheck / imgSecCheck），下方展示服务端返回值。</Text>

      <View className='sd-card'>
        <Text className='sd-label'>文本检测（msgSecCheck）</Text>
        <Textarea
          className='sd-input'
          value={text}
          maxlength={500}
          onInput={(e) => setText(e.detail.value)}
        />
        <Button className='sd-btn' disabled={busy} loading={busy} onClick={checkText}>检测文本</Button>
      </View>

      <View className='sd-card'>
        <Text className='sd-label'>图片检测（imgSecCheck）</Text>
        <Input
          className='sd-input'
          placeholder='粘贴图片公网地址'
          value={imgUrl}
          onInput={(e) => setImgUrl(e.detail.value)}
        />
        <Button className='sd-btn' disabled={busy} loading={busy} onClick={checkImage}>检测图片</Button>
      </View>

      {result && (
        <View className='sd-result'>
          <Text className='sd-result-title'>返回结果</Text>
          <Text className='sd-result-json'>{result}</Text>
        </View>
      )}
    </View>
  )
}
