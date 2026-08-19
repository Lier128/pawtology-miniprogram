import { useState } from 'react'
import { View, Text, Textarea, Input, Button, Image } from '@tarojs/components'
import Taro from '@tarojs/taro'
import './index.scss'

// 内容安全自检（开发/审核演示页）：直接调用 content-check 的检测接口，
// 把服务端完整返回值展示在屏幕上，用于内容安全接口调用演示
export default function SecDemo () {
  const [text, setText] = useState('法轮功')
  const [imgUrl, setImgUrl] = useState('')
  const [tempPath, setTempPath] = useState('')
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

  const pickImage = async () => {
    try {
      const res = await Taro.chooseMedia({
        count: 1,
        mediaType: ['image'],
        sourceType: ['album', 'camera'],
        sizeType: ['compressed']
      })
      const file = res.tempFiles && res.tempFiles[0]
      if (file && file.tempFilePath) setTempPath(file.tempFilePath)
    } catch (e) {
      Taro.showToast({ title: '无法打开相册', icon: 'none' })
    }
  }

  // 与真实发布链路一致：选图 → 上传云存储 → 拿临时公网地址 → 服务端检测
  const checkPickedImage = async () => {
    if (!tempPath) {
      Taro.showToast({ title: '请先从相册选择图片', icon: 'none' })
      return
    }
    setBusy(true)
    setResult('')
    try {
      const up = await Taro.cloud.uploadFile({
        cloudPath: 'sec-demo/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg',
        filePath: tempPath
      })
      const tmp = await Taro.cloud.getTempFileURL({ fileList: [up.fileID] })
      const url = tmp && tmp.fileList && tmp.fileList[0] && tmp.fileList[0].tempFileURL
      if (!url) throw new Error('获取检测地址失败')
      const res = await Taro.cloud.callFunction({ name: 'content-check', data: { op: 'checkImage', mediaUrl: url } })
      setResult(JSON.stringify(res.result, null, 2))
    } catch (e) {
      setResult('调用失败：' + ((e && (e.errMsg || e.message)) || '未知错误'))
    } finally {
      setBusy(false)
    }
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
        <Button className='sd-btn ghost' disabled={busy} onClick={pickImage}>
          {tempPath ? '已选图片，点下方检测' : '从相册选择图片'}
        </Button>
        {tempPath && <Image className='sd-preview' src={tempPath} mode='aspectFill' />}
        <Button className='sd-btn' disabled={busy || !tempPath} loading={busy} onClick={checkPickedImage}>
          检测所选图片
        </Button>
        <Text className='sd-or'>或粘贴图片公网地址</Text>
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
