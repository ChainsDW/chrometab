<script setup lang="ts">
import {ref} from "vue"
import {Space, Row, Col, List, ListItem, ListItemMeta} from "ant-design-vue"
import axios from "axios";
const news = ref()
const getNews = () => {
  axios.get("https://www.zhihu.com/api/v3/feed/topstory/hot-lists/total?limit=10&desktop=true").then(res => {
    news.value = res.data.data
  })
}
getNews()
</script>

<template>
  <div class="white">
    <List item-layout="vertical" size="large" :data-source="news">
      <template #renderItem="{ item }">
        <ListItem key="item.target.id" class="glass">
          <template #extra>
            <div style="padding: 10px 0">
              <img width="100" height="100" :src="item.children[0].thumbnail">
            </div>
          </template>
          <ListItemMeta>
            <template #description>
              <p class="three-hidden">{{ item.target.excerpt }}</p>
            </template>
            <template #title>
              <a :href="`https://www.zhihu.com/question/${item.target.id}`">{{ item.target.title }}</a>
            </template>
          </ListItemMeta>
        </ListItem>
      </template>
    </List>
  </div>
</template>

<style>
.glass{
  color: white;
  overflow: hidden;
  background-color: rgba(0,0,0,0.2);
  backdrop-filter: blur(10px);
  border-radius: 5px;
}
.white {
  margin-right: 45px;
  color: white!important;
  overflow-y: scroll;
  max-height: 850px;
}
.ant-list-item-meta-title a{
  color: white!important;
}
.ant-list-item{
  padding: 1px 10px !important;
}
.ant-list-item-meta-description{
  color: #b3b3b3 !important;
}
.three-hidden{
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
</style>