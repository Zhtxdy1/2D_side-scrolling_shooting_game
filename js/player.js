// player.js
export class Player
{
    constructor(x, y,stats = null)
    {
        this.x = x;
        this.y = y;
        // 雪碧图帧原始尺寸（如果TexturePacker未缩放则为1080×720；若缩放过请按实际调整）
        this.frameWidth = 1080;
        this.frameHeight = 720;
        // 游戏内显示尺寸（画布1080×720，角色约占1/3高度）
        this.displayWidth = 270;
        this.displayHeight = 180;
        this.speed = 5;

        // 动画状态
        this.state = 'idle'; // 'idle', 'walk', 'shoot'
        this.facingRight = true;

        // 行走动画
        this.walkSprite = new Image();
        this.walkSprite.src = 'assets/sprites/player_walk.png';
        this.walkFrameCount = 23;
        this.walkFrame = 0;
        this.walkTimer = 0;
        this.walkInterval = 6;

        // 射击动画
        this.shootSprite = new Image();
        this.shootSprite.src = 'assets/sprites/player_shooting.png';
        this.shootFrameCount = 4;   // 请根据实际雪碧图帧数修改
        this.shootFrame = 0;
        this.shootTimer = 0;
        this.shootInterval = 4;      // 射击动画速度
        this.shootRequested = false; // 是否已请求发射子弹（在特定帧触发）
        this.wantsToShoot = false;   // 外部射击指令

        // 跳跃动画
        this.jumpSprite = new Image();
        this.jumpSprite.src = 'assets/sprites/player_jumping.png';
        this.jumpFrameCount = 20;
        this.jumpFrame = 0;
        this.jumpTimer = 0;
        this.jumpInterval = 5;  // 跳跃动画播放速度

        // 换弹动画
        this.reloadSprite = new Image();
        this.reloadSprite.src = 'assets/sprites/player_reload.png';
        this.reloadFrameCount = 100;
        this.reloadFrame = 0;
        this.reloadTimer = 0;
        this.reloadInterval = 3;  // 换弹动画播放速度

        // 射击间隔定时器标识
        this._shootInterval = null;

        // 待机动画（1帧）
        this.idleSprite = new Image();
        this.idleSprite.src = 'assets/sprites/player_aim.png';

        // 死亡动画
        this.deathSprite = new Image();
        this.deathSprite.src = 'assets/sprites/player_death.png';
        this.deathFrameCount = 100;
        this.deathFrame = 0;
        this.deathTimer = 0;
        this.deathInterval = 4;
        this.isDead = false;
        this.deathComplete = false;


        // 生命值
        this.maxHp = 100;
        this.hp = 100;

        // 弹药系统
        this.magazineSize = 30;
        this.maxReserve = 240;
        this.currentMagazine = 30;
        this.currentReserve = 210;   // 初始30/210 = 总240
        this.damage = 25;
        // 换弹相关标记
        this.isReloading = false;    // 可替代原有的 reload 状态判断

        //受伤无敌时间
        this.invincible = false;
        this.invincibleTimer = 0;
        
        // 道具系统
        this.items = {
            medkit: 0,      // 医疗包数量
            ammobox: 0,     // 弹药箱数量
            powerup: 0      // 力量药剂数量
        };
        this.selectedSlot = 0;        // 当前选中道具槽位：0=枪械，1=医疗包，2=弹药箱，3=力量药剂
        this.powerupActive = false;   // 力量药剂是否激活
        this.powerupTimer = 0;        // 力量药剂剩余时间（帧）
        this.normalDamage = 25;       // 基础伤害
        this.buffedDamage = 34;       // 力量药剂伤害
        this.damage = 25;             // 当前伤害
        
        this.stats = stats;

    }

    // 请求射击（外部调用）
    shoot()
    {
        if (this.state === 'reload' || this.state === 'jump' || this.isDead) return;
        if (this.currentMagazine <= 0)
        {
            // 弹匣空，自动尝试换弹
            this.reload();
            return;
        }
        this.wantsToShoot = true;
    }

    jump()
    {
        // 只能在地面（非跳跃、非换弹）时起跳
        if (this.state !== 'jump' && this.state !== 'reload')
        {
            this.state = 'jump';
            this.jumpFrame = 0;
            this.jumpTimer = 0;
        }
    }

    reload()
    {
        if (this.state !== 'jump' && this.state !== 'reload' && this.state !== 'shoot' && !this.isDead)
        {
            if (this.currentMagazine === this.magazineSize) return; // 已满
            if (this.currentReserve <= 0) return; // 无备用弹
            this.state = 'reload';
            // 播放换弹声音
            if (window.gameSounds && window.gameSounds.reload)
            {
                window.gameSounds.reload.play().catch(() => {});
            }

            this.reloadFrame = 0;
            this.reloadTimer = 0;
            this.isReloading = true;
        }
    }

    takeDamage(amount)
    {
        if (this.isDead || this.invincible) return;
        this.hp -= amount;
        if (this.stats) this.stats.totalDamageTaken += amount;
        if (this.hp <= 0)
        {
            this.hp = 0;
            this.die();
        }
        this.invincible = true;
        this.invincibleTimer = 30;//30帧无敌帧
    }


    die()
    {
        if (!this.isDead)
        {
            this.state = 'death';
            this.deathFrame = 0;
            this.deathTimer = 0;
            this.isDead = true;
            this.deathComplete = false;
        }
    }

    selectSlot(index)
    {
        if (index >= 0 && index <= 3) this.selectedSlot = index;
    }

    useSelectedItem()
    {
        if (this.state === 'shoot' || this.state === 'reload' || this.isDead) return;

        switch (this.selectedSlot)
        {
            case 1: // 医疗包
            if (this.items.medkit > 0)
            {
                this.items.medkit--;
                this.hp = Math.min(this.maxHp, this.hp + 25);
                if (this.stats) this.stats.medkitUsed++;
            }
            break;
        case 2: // 弹药箱
            if (this.items.ammobox > 0)
            {
                this.items.ammobox--;
                this.currentReserve = Math.min(this.maxReserve, this.currentReserve + 60);
                if (this.stats) this.stats.ammoboxUsed++;
            }
            break;
        case 3: // 力量药剂
            if (this.items.powerup > 0)
            {
                this.items.powerup--;
                this.powerupActive = true;
                this.powerupTimer = 60 * 60;
                this.damage = this.buffedDamage;
                if (this.stats) this.stats.powerupUsed++;
            }
            break;
        }
    }


    update(keys)
{
    // ===== 处理外部射击请求（在非换弹状态下才允许启动射击） =====
    if (this.wantsToShoot && this.state !== 'shoot' && this.state !== 'reload')
    {
        this.state = 'shoot';
        this.shootFrame = 0;
        this.shootTimer = 0;
        this.shootRequested = false;
    }
    this.wantsToShoot = false;

    // ===== 跳跃状态处理 =====
    if (this.state === 'jump')
    {
        this.jumpTimer++;
        if (this.jumpTimer >= this.jumpInterval)
        {
            this.jumpFrame++;
            this.jumpTimer = 0;
            if (this.jumpFrame >= this.jumpFrameCount)
            {
                // 跳跃结束，返回站立或行走
                if (keys['KeyA'] || keys['KeyD'])
                {
                    this.state = 'walk';
                    this.walkFrame = 0;
                }
                else
                {
                    this.state = 'idle';
                }
                this.jumpFrame = 0;
            }
        }
        return; // 跳跃期间禁止移动
    }

    // ===== 换弹状态处理 =====
    if (this.state === 'reload')
        {
            // 播放换弹动画
            this.reloadTimer++;
            if (this.reloadTimer >= this.reloadInterval)
            {
                this.reloadFrame++;
                this.reloadTimer = 0;
                if (this.reloadFrame >= this.reloadFrameCount)
                {
                    // 实际换弹
                    const remaining = this.currentMagazine;
                    this.currentReserve += remaining;
                    const need = this.magazineSize;
                    const take = Math.min(need, this.currentReserve);
                    this.currentMagazine = take;
                    this.currentReserve -= take;
                    this.isReloading = false;
        
                    // 换弹结束，恢复为行走或站立
                    if (keys['KeyA'] || keys['KeyD'])
                    {
                        this.state = 'walk';
                        this.walkFrame = 0;
                    }
                    else
                    {
                        this.state = 'idle';
                    }
                    this.reloadFrame = 0;
                }
            }
        
            // 换弹时允许移动
            let moving = false;
            if (keys['KeyA'])
            {
                this.x -= this.speed;
                this.facingRight = false;
                moving = true;
            }
            if (keys['KeyD'])
            {
                this.x += this.speed;
                this.facingRight = true;
                moving = true;
            }
        
            return; // 换弹期间禁止射击（已通过 shoot() 拦截），也不进入其他状态
        }

    // ===== 射击状态处理 =====
    if (this.state === 'shoot')
    {
        this.shootTimer++;
        if (this.shootTimer >= this.shootInterval)
        {
            this.shootFrame++;
            this.shootTimer = 0;
            // 在第3帧产生子弹
            if (this.shootFrame === 3 && !this.shootRequested)
            {
                this.shootRequested = true;
                this._pendingBullet = true;
                if (this.currentMagazine > 0)
                    {
                        this.currentMagazine--;
                        this.shootRequested = true;
                        this._pendingBullet = true;
                    }
                    else
                    {
                        // 没子弹，不产生子弹，并可以自动开始换弹
                        this.shootRequested = false;
                        this.reload();
                    }
            }
            if (this.shootFrame >= this.shootFrameCount)
            {
                if (keys['KeyA'] || keys['KeyD'])
                {
                    this.state = 'walk';
                    this.walkFrame = 0;
                }
                else
                {
                    this.state = 'idle';
                    this.walkFrame = 0;
                }
                this.shootFrame = 0;
            }
        }
        return; // 射击期间不能移动
    }

    // ===== 死亡状态处理 =====
    if (this.state === 'death')
        {
            this.deathTimer++;
            if (this.deathTimer >= this.deathInterval)
            {
                this.deathFrame++;
                this.deathTimer = 0;
                if (this.deathFrame >= this.deathFrameCount)
                {
                    this.deathComplete = true; // 通知外部游戏结束
                }
            }
            return; // 死亡时禁止一切操作
        }

    // ===== 受伤无敌时间处理 =====
    if (this.invincibleTimer > 0)
    {
        this.invincibleTimer--;
        if (this.invincibleTimer <= 0) this.invincible = false;
    }    

    // ===== 行走/站立状态 =====
    let moving = false;
    if (keys['KeyA'])
    {
        this.x -= this.speed;
        this.facingRight = false;
        moving = true;
    }
    if (keys['KeyD'])
    {
        this.x += this.speed;
        this.facingRight = true;
        moving = true;
    }

    if (moving)
    {
        this.state = 'walk';
        this.walkTimer++;
        if (this.walkTimer >= this.walkInterval)
        {
            this.walkFrame = (this.walkFrame + 1) % this.walkFrameCount;
            this.walkTimer = 0;
        }
    }
    else
    {
        this.state = 'idle';
        this.walkFrame = 0;
    }

    // 力量药剂计时
    if (this.powerupActive)
        {
            this.powerupTimer--;
            if (this.powerupTimer <= 0)
            {
                this.powerupActive = false;
                this.damage = this.normalDamage;
            }
        }

    

    
}

    // 检查是否有待处理的子弹生成请求（由game调用后清除）
    hasPendingBullet()
    {
        if (this._pendingBullet)
        {
            this._pendingBullet = false;
            return true;
        }
        return false;
    }

    draw(ctx)
    {
        ctx.save();
        let sprite, frameIndex, frameW, frameH;
        if (this.state === 'shoot')
        {
            sprite = this.shootSprite;
            frameIndex = this.shootFrame;
            frameW = this.shootFrameWidth || this.frameWidth;
            frameH = this.shootFrameHeight || this.frameHeight;
        }
        else if (this.state === 'jump')
        {
            sprite = this.jumpSprite;
            frameIndex = this.jumpFrame;
            frameW = this.frameWidth;   // 若跳跃雪碧图帧宽不同，请单独设置
            frameH = this.frameHeight;
        }
        else if (this.state === 'reload')
        {
            sprite = this.reloadSprite;
            frameIndex = this.reloadFrame;
            frameW = this.frameWidth;
            frameH = this.frameHeight;
        }

        else if (this.state === 'death')
        {
            sprite = this.deathSprite;
            frameIndex = this.deathFrame;
            frameW = this.frameWidth;
            frameH = this.frameHeight;
        }

        else if (this.state === 'idle')
        {
            sprite = this.idleSprite;
            frameIndex = 0;          // 只有1帧
            frameW = this.frameWidth;
            frameH = this.frameHeight;
        }
        else
        {
            // 行走状态
            sprite = this.walkSprite;
            frameIndex = this.walkFrame;
            frameW = this.frameWidth;
            frameH = this.frameHeight;
        }

        const sx = frameIndex * frameW;
        const sy = 0;

        if (!this.facingRight)
        {
            ctx.translate(this.x + this.displayWidth, this.y);
            ctx.scale(-1, 1);
            ctx.drawImage(sprite, sx, sy, frameW, frameH, 0, 0, this.displayWidth, this.displayHeight);
        }
        else
        {
            ctx.drawImage(sprite, sx, sy, frameW, frameH, this.x, this.y, this.displayWidth, this.displayHeight);
        }
        ctx.restore();
    }
}