<template>
  <div class="wallpaper">
    <video :src="vi[index]" style="width: 100%;height: 100%;object-fit: cover;position: absolute;top: 0;left: 0;" autoplay="autoplay" loop="loop" muted="muted"></video>
    <Layout style="background-color: rgba(0,0,0,0)">
      <LayoutHeader :style="headerStyle"></LayoutHeader>
      <LayoutContent>
        <Row>
          <Col :span="6">
            <Left></Left>
          </Col>
          <Col :span="10">
            <Home></Home>
          </Col>
          <Col :span="8">
            <Right></Right>
          </Col>
        </Row>
      </LayoutContent>
    </Layout>
    <div class="glass setting-right">
      <div></div>
      <div style="padding: 5px; text-align: center">
        <Button size="small" ghost @click="netIndex">
          <template #icon>
            <DeliveredProcedureOutlined />
          </template>
        </Button>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref } from 'vue';
import type { CSSProperties } from 'vue';
import Home from './components/Home.vue';
import Left from './components/left.vue';
import Right from './components/right.vue';
import {Layout, LayoutHeader, LayoutContent,Row, Col, Button} from "ant-design-vue"
import {DeliveredProcedureOutlined} from "@ant-design/icons-vue"
// import Video1 from "./assets/bing.png"
// import Video2 from "./assets/to_the_moon_by_visualdon_loop.mp4"
export default defineComponent({
  name: 'App',
  components: {
    Home,
    Layout,
    LayoutHeader,
    LayoutContent,
    Row,
    Col,
    Left,
    Right,
    Button,
    DeliveredProcedureOutlined
  },
  setup(){
    const index = ref(1)
    const netIndex = () => {
      if(vi.value.length <= (index.value + 1)){
        index.value = 0
      }else {
        index.value += 1
      }
    }
    const vi = ref([require("./assets/to_the_moon_by_visualdon_loop.mp4"), require("./assets/Ahri-with-Candles-4K.mp4"), require("./assets/Dolphin Island.mp4")])
    const headerStyle: CSSProperties = {
      textAlign: 'center',
      color: '#fff',
      height: 64,
      paddingInline: 50,
      lineHeight: '64px',
      backgroundColor: "rgba(0,0,0,0)",
    };
    return{headerStyle, vi, index, netIndex}
  }
});
</script>

<style>
#app {
  position: absolute;
  top:0;
  left:0;
  right: 0;
  bottom: 0;
  /*background-image: url("https://api.yimian.xyz/img?type=moe&size=1920x1080 ");*/
}
.glass{
  color: white;
  overflow: hidden;
  background-color: rgba(0,0,0,0.2);
  backdrop-filter: blur(10px);
  border-radius: 5px;
}
.setting-right{
  position: absolute;
  right: 0;
  top: 0;
  bottom: 0;
  width: 40px;
  display: flex;
  justify-content: space-between;
  flex-direction: column;
}
.ant-layout-content{
  position: absolute;
  top: 64px;
  bottom: 0;
  left: 0;
  right: 0;
  overflow-y: scroll;
}
/*.wallpaper{*/
/*  background-image: url("https://api.yimian.xyz/img?type=wallpaper");*/
/*}*/
</style>
