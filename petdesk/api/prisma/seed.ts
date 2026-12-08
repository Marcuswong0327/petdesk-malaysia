import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const demoUsers = [
    {
      firebaseUid: 'demo-petparent-mei',
      email: 'mei.ling@petdesk.local',
      displayName: 'Mei Ling & Mochi',
      avatarUrl: 'https://api.dicebear.com/9.x/thumbs/svg?seed=MeiMochi',
      bio: 'Golden Retriever mom in PJ. Sharing daily walks & nutrition tips.',
    },
    {
      firebaseUid: 'demo-petparent-harman',
      email: 'harman@petdesk.local',
      displayName: 'Harman & Milo',
      avatarUrl: 'https://api.dicebear.com/9.x/thumbs/svg?seed=HarmanMilo',
      bio: 'First-time Shiba Inu dad learning puppy training & vaccine schedules.',
    },
    {
      firebaseUid: 'demo-petparent-aisyah',
      email: 'aisyah@petdesk.local',
      displayName: 'Aisyah & Oyen',
      avatarUrl: 'https://api.dicebear.com/9.x/thumbs/svg?seed=AisyahOyen',
      bio: 'Two indoor ginger cats. Obsessed with monthly growth photos.',
    },
  ]

  const users = []
  for (const u of demoUsers) {
    const user = await prisma.user.upsert({
      where: { firebaseUid: u.firebaseUid },
      update: { displayName: u.displayName, avatarUrl: u.avatarUrl, bio: u.bio },
      create: u,
    })
    users.push(user)
  }

  const [mei, harman, aisyah] = users
  const existingPosts = await prisma.post.count()
  if (existingPosts > 0) {
    console.log('Seed skipped: posts already exist.')
    return
  }

  await prisma.$transaction(async (tx) => {
    const post1 = await tx.post.create({
      data: {
        authorId: mei.id,
        content:
          'Mochi just finished her 6-month deworming and gained 1.2kg this month! Any recommendations for grain-free kibble that is gentle on sensitive tummies in Malaysia?',
        likeCount: 2,
        starCount: 1,
        commentCount: 2,
        images: {
          create: [
            {
              objectKey: 'seed/mochi-park.jpg',
              url: 'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&w=900&q=80',
              sortOrder: 0,
            },
          ],
        },
      },
    })

    const post2 = await tx.post.create({
      data: {
        authorId: aisyah.id,
        content:
          'Oyen refused to drink from his ceramic bowl until we switched to a stainless-steel water fountain. Now his daily hydration is double! Sharing in case any cat parents are struggling with picky drinkers.',
        likeCount: 1,
        starCount: 1,
        commentCount: 1,
        images: {
          create: [
            {
              objectKey: 'seed/oyen-nap.jpg',
              url: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=900&q=80',
              sortOrder: 0,
            },
          ],
        },
      },
    })

    await tx.user.update({ where: { id: mei.id }, data: { postsCount: { increment: 1 } } })
    await tx.user.update({ where: { id: aisyah.id }, data: { postsCount: { increment: 1 } } })

    const topComment = await tx.comment.create({
      data: {
        postId: post1.id,
        authorId: harman.id,
        content:
          'We switched Milo to salmon-based limited-ingredient kibble and added a spoon of steamed pumpkin—worked wonders within 4 days!',
        likeCount: 1,
        replyCount: 1,
      },
    })

    await tx.comment.create({
      data: {
        postId: post1.id,
        authorId: mei.id,
        parentId: topComment.id,
        replyToUserId: harman.id,
        content: 'Thank you! Going to try steamed pumpkin tonight and see how Mochi likes it.',
      },
    })

    await tx.comment.create({
      data: {
        postId: post2.id,
        authorId: mei.id,
        content: 'Stainless steel fountains are a game changer—so much easier to sanitize too!',
      },
    })

    await tx.postLike.createMany({
      data: [
        { userId: harman.id, postId: post1.id },
        { userId: aisyah.id, postId: post1.id },
        { userId: mei.id, postId: post2.id },
      ],
    })

    await tx.postStar.createMany({
      data: [
        { userId: harman.id, postId: post1.id },
        { userId: harman.id, postId: post2.id },
      ],
    })

    await tx.commentLike.create({
      data: { userId: mei.id, commentId: topComment.id },
    })

    await tx.follow.create({
      data: { followerId: harman.id, followingId: mei.id },
    })
    await tx.user.update({ where: { id: harman.id }, data: { followingCount: { increment: 1 } } })
    await tx.user.update({ where: { id: mei.id }, data: { followersCount: { increment: 1 } } })
  })

  console.log('Seed completed successfully.')
}

main()
  .catch((err) => {
    console.error('Seed failed:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
