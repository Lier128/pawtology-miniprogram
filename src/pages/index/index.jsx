import { View, Text, Button } from '@tarojs/components'
import Taro from '@tarojs/taro'
import './index.scss'

export default function Index () {
  const go = () => {
    Taro.navigateTo({ url: '/pages/pets/index' })
  }

  return (
    <View className='mh-page'>
      <View className='mh-hero'>
        <Text className='mh-title'>毛孩食堂</Text>
        <Text className='mh-sub'>给毛孩子先查一下再喂</Text>
      </View>
      <Button className='mh-btn' onClick={go}>开始安检</Button>
    </View>
  )
}