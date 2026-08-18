import { Component } from 'react'
import Taro from '@tarojs/taro'
import { CLOUD_ENV } from './config/env'
import { ensureLogin } from './lib/auth'
import { checkUpdate } from './lib/update'
import './app.scss'

class App extends Component {
  componentDidMount () {
    this.initCloud()
    this.initShareAndUpdate()
  }

  initShareAndUpdate () {
    try {
      const wxApi = typeof wx !== 'undefined' ? wx : Taro
      if (typeof wxApi.showShareMenu === 'function') {
        wxApi.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] })
      }
    } catch (e) {}
    checkUpdate()
  }

  async initCloud () {
    try {
      if (!Taro.cloud) return
      if (CLOUD_ENV) {
        Taro.cloud.init({ env: CLOUD_ENV, traceUser: true })
      } else {
        Taro.cloud.init({ traceUser: true })
      }
      await ensureLogin()
      this.initPrivacy()
    } catch (e) {
      // 云开发未开通/云函数未部署时保持游客模式
    }
  }

  initPrivacy () {
    try {
      const wxApi = typeof wx !== 'undefined' ? wx : Taro
      if (typeof wxApi.requirePrivacyAuthorize !== 'function') return
      wxApi.requirePrivacyAuthorize({
        success: () => {},
        fail: () => {
          wxApi.showModal({
            title: '需要您同意隐私保护指引',
            content: '头像上传、拍照分析等功能需要用到相册/相机与照片信息，请先阅读并同意《用户隐私保护指引》。',
            confirmText: '查看指引',
            cancelText: '暂不同意',
            success: (r) => {
              if (r.confirm && typeof wxApi.openPrivacyContract === 'function') {
                wxApi.openPrivacyContract({})
              }
            }
          })
        }
      })
    } catch (e) {}
  }

  render () {
    return this.props.children
  }
}

export default App
