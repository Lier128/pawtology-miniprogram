import { Component } from 'react'
import Taro from '@tarojs/taro'
import { CLOUD_ENV } from './config/env'
import { ensureLogin } from './lib/auth'
import './app.scss'

class App extends Component {
  componentDidMount () {
    this.initCloud()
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
    } catch (e) {
      // 云开发未开通/云函数未部署时保持游客模式
    }
  }

  render () {
    return this.props.children
  }
}

export default App