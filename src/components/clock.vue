<template>
  <div class="time glass">
    <div class="clock-time">{{ now }}</div>
    <div class="clock-date">
      {{ week }}
      {{ month }}
      {{ date }}
    </div>
  </div>
</template>

<script lang="ts" setup>
import {onBeforeUnmount, ref} from "vue"
import dayjs from "dayjs"

const now = ref("")
const week = ref("")
const month = ref("")
const date = ref("")
const weeks = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', "August", "September", "October", "November", "December"]
let timer: number | undefined

const updateNow = () => {
  const current = new Date()
  now.value = dayjs(current).format("HH:mm")
  week.value = weeks[current.getDay()]
  month.value = months[current.getMonth()]
  date.value = current.getDate()
}

updateNow()
timer = window.setInterval(updateNow, 60000)

onBeforeUnmount(() => {
  if (timer) {
    window.clearInterval(timer)
  }
})
</script>

<style scoped>
.glass{
  color: white;
  overflow: hidden;
  background-color: rgba(0,0,0,0.2);
  backdrop-filter: blur(10px);
  border-radius: 5px;
}
.time{
  width: 100%;
  height: 100%;
  padding: 8px 12px;
  text-align: center;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  justify-content: center;
  container-type: size;
}
.clock-time{
  font-size: clamp(24px, 44cqh, 40px);
  line-height: 1.1;
}
.clock-date{
  font-size: clamp(11px, 15cqh, 18px);
  line-height: 1.3;
}
</style>
