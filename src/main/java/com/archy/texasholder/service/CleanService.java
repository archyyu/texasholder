package com.archy.texasholder.service;

import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import jakarta.annotation.Resource;

@Service
@EnableScheduling
public class CleanService {
    
    @Resource
    private RoomService roomService;
    
    @Resource
    private UserService userService;

    // run every 5 minutes
    @Scheduled(cron = "0 0/5 * * * ?")
    public void cleanUsers()
    {
        userService.cleanUsers();
    }

    // run every 5 minutes
    @Scheduled(cron = "0 0/5 * * * ?")
    public void cleanRooms()
    {
        roomService.cleanRooms();
    }

}
