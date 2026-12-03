import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { configureApp } from './common/app-config';

async function bootstrap() {
  const logger = new Logger('TalkNexBootstrap');
  const app = await NestFactory.create(AppModule, { rawBody: true });

  configureApp(app);

  if (process.env.NODE_ENV !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('TalkNex AI Voice SaaS Platform API')
      .setDescription(
        'RESTful API specifications for the TalkNex Autonomous AI Voice Platform, Client Portal, Telephony & Super Admin.'
      )
      .setVersion('1.0')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document, {
      customSiteTitle: 'TalkNex API Documentation'
    });
  }

  const port = process.env.PORT || 4000;
  await app.listen(port);
  logger.log(`TalkNex API server is listening on http://localhost:${port}/api/v1`);
}

bootstrap();
