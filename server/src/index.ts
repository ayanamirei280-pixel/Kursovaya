import { env } from './config/env'
import { createApp } from './app'

createApp().listen(env.PORT, () => {
  console.log(`API:     http://localhost:${env.PORT}/api/v1`)
  console.log(`Swagger: http://localhost:${env.PORT}/api/docs`)
})
